import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  Eye,
  Edit3,
  Trash2,
  RefreshCw,
  Calendar,
  ClipboardCheck,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useBreakdowns } from '../../../context/BreakdownContext';
import { useMachines } from '../../../context/MachineContext';
import { useNotifications } from '../../../context/NotificationContext';
import { extractRcaApiError } from './rcaService';
import Modal from '../../../components/common/Modal';
import StatusBadge from '../../../components/common/StatusBadge';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';
import {
  calculateDowntimeMinutes,
  formatDowntime,
  formatDateTimeDisplay,
} from './breakdownData';
import { RCA_STATUS_VARIANTS } from './rcaData';

const RCAManagement = () => {
  const navigate = useNavigate();
  const { activeRole, user, hasPermission } = useAuth();
  const { notify } = useNotifications();
  const {
    breakdowns,
    rcaReports,
    rcaEligibleBreakdowns,
    isBreakdownsLoading,
    breakdownsError,
    isRcaLoading,
    rcaError,
    nowMs,
    refreshBreakdowns,
    refreshRcaReports,
    deleteRca,
    getRcaByBreakdownId,
  } = useBreakdowns();
  const { machines } = useMachines();

  const isAdminUser =
    String(activeRole || user?.role || user?.roleName || '')
      .trim()
      .toLowerCase() === 'admin' || hasPermission('admin.manage_users');

  const [deletingRca, setDeletingRca] = useState(null);
  const [isDeletingRca, setIsDeletingRca] = useState(false);
  const [deleteRcaError, setDeleteRcaError] = useState('');
  const isDeletingRcaRef = useRef(false);

  const handleConfirmDeleteRca = async () => {
    if (!isAdminUser || !deletingRca || isDeletingRcaRef.current) return;
    isDeletingRcaRef.current = true;
    setIsDeletingRca(true);
    setDeleteRcaError('');
    try {
      const res = await deleteRca(deletingRca.rcaId);
      const removedCode = deletingRca.rcaId;
      setDeletingRca(null);
      notify({
        type: 'info',
        title: 'RCA Report Deleted',
        message: res?.message || `RCA report ${removedCode} has been deleted.`,
        roles: ['Admin', 'Engineer'],
        route: '/breakdowns/rca',
      });
    } catch (err) {
      setDeleteRcaError(
        extractRcaApiError(
          err,
          'Failed to delete RCA report (backend DELETE /api/rca/{id} endpoint may not be implemented yet).'
        )
      );
    } finally {
      isDeletingRcaRef.current = false;
      setIsDeletingRca(false);
    }
  };

  const machineById = machines.reduce((acc, m) => {
    acc[m.id] = m;
    return acc;
  }, {});

  // Admin Register Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Engineer Action Plan Filters
  const [engSearch, setEngSearch] = useState('');
  const [engStatusFilter, setEngStatusFilter] = useState('All Status');

  const isAdminView = hasPermission('breakdowns.close');

  // Engineer View: all breakdowns with Handover Time recorded and > 30 mins not yet finalized/closed
  const engineerActionPlans = rcaEligibleBreakdowns
    .map((b) => {
      const linkedRca = getRcaByBreakdownId(b.breakdownId);
      const rcaStatus = linkedRca ? linkedRca.status : 'RCA Required';
      const handoverEnd =
        b.handoverDateTime ||
        b.handover_at ||
        b.machineHandoverTime ||
        b.resolved_at ||
        null;
      const hasHandover = Boolean(handoverEnd);
      const calcMins = hasHandover
        ? calculateDowntimeMinutes(
            b.startTime || b.breakdownStartTime,
            handoverEnd,
            null
          )
        : calculateDowntimeMinutes(
            b.startTime || b.breakdownStartTime,
            null,
            nowMs
          );
      const downtimeMins = hasHandover
        ? calcMins ?? b.downtimeMinutes
        : calcMins;
      const machineMeta = machineById[String(b.machineId)];
      return {
        ...b,
        machineName: machineMeta?.name || b.machineName,
        machineSrNo: b.machineSrNo || machineMeta?.machineSrNo || '',
        machineCategory: machineMeta?.category || '—',
        machineModel: machineMeta?.model || '—',
        machineSerialNo: machineMeta?.serialNo || '—',
        linkedRca,
        rcaStatus,
        downtimeMins,
        isLiveDowntime: !hasHandover,
      };
    })
    .filter(
      (row) =>
        row.status !== 'Closed' &&
        row.status !== 'Resolved' &&
        row.rcaStatus !== 'Closed' &&
        !row.isLiveDowntime &&
        (row.downtimeMins !== null
          ? row.downtimeMins > 30
          : Boolean(row.requiresRca))
    )
    .filter((row) => {
      const q = engSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        [
          row.linkedRca?.rcaId,
          row.breakdownId,
          row.machineId,
          row.machineName,
          row.machineSrNo,
          row.machineModel,
          row.machineSerialNo,
          row.problemDescription,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      const matchesStatus =
        engStatusFilter === 'All Status' || row.rcaStatus === engStatusFilter;
      return matchesSearch && matchesStatus;
    });

  // Admin View: Submitted & Closed RCA Reports Register
  const adminRegisterRows = rcaReports
    .filter((r) => r.status !== 'Draft')
    .map((report) => {
      const bd = breakdowns.find((b) => b.breakdownId === report.breakdownId);
      const machineId = bd?.machineId || '—';
      const machineMeta = machineById[machineId];
      return {
        ...report,
        machineId,
        machineName: machineMeta?.name || bd?.machineName || report.productName || '—',
        machineCategory: machineMeta?.category || '—',
        machineModel: machineMeta?.model || '—',
        machineSerialNo: machineMeta?.serialNo || '—',
        breakdownDate: bd?.breakdownDate || report.submissionDate || '—',
        assignedEngineer: bd?.assignedEngineer || report.submittedBy || '—',
      };
    })
    .filter((row) => {
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        [
          row.rcaId,
          row.breakdownId,
          row.machineId,
          row.machineName,
          row.machineModel,
          row.machineSerialNo,
          row.problemDescription,
          row.finalRootCause,
          row.assignedEngineer,
          row.submittedBy,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      const matchesStatus =
        statusFilter === 'All Status' || row.status === statusFilter;
      const matchesFrom =
        !fromDate || (row.submissionDate && row.submissionDate >= fromDate);
      const matchesTo =
        !toDate || (row.submissionDate && row.submissionDate <= toDate);
      return matchesSearch && matchesStatus && matchesFrom && matchesTo;
    });

  const adminPagination = usePagination(
    adminRegisterRows,
    10,
    `${activeRole}|${searchQuery}|${statusFilter}|${fromDate}|${toDate}`
  );

  const engineerPagination = usePagination(
    engineerActionPlans,
    10,
    `${activeRole}|${engSearch}|${engStatusFilter}`
  );

  const handleRefreshAll = () => {
    refreshBreakdowns();
    refreshRcaReports();
  };

  const handleResetAdminFilters = () => {
    setSearchQuery('');
    setStatusFilter('All Status');
    setFromDate('');
    setToDate('');
    handleRefreshAll();
  };

  const handleResetEngineerFilters = () => {
    setEngSearch('');
    setEngStatusFilter('All Status');
    handleRefreshAll();
  };

  const combinedError = rcaError || breakdownsError;
  const isAnyLoading = isBreakdownsLoading || isRcaLoading;

  return (
    <div className="space-y-5">
      {combinedError && (
        <div className="p-3.5 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold flex items-center justify-between gap-3">
          <span>{combinedError}</span>
          <button
            type="button"
            onClick={handleRefreshAll}
            className="px-3 py-1 rounded-lg bg-white border border-[#fecaca] text-[#b91c1c] hover:bg-[#fef2f2] cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* ==================== ADMIN VIEW: RCA REPORTS REGISTER ==================== */}
      {isAdminView ? (
        <>
          {/* Top Header & CAPA Filters Card */}
          <section className="bg-white rounded-2xl border border-[#edf1f7] p-5 sm:p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#0f172a]">
                  RCA Reports
                </h2>
                <p className="text-xs font-medium text-[#64748b] mt-0.5">
                  Root Cause Analysis reports submitted for machine breakdowns.
                </p>
              </div>
              <span className="px-3.5 py-1.5 rounded-full bg-[#eef4ff] text-[#0c1bd6] text-xs font-extrabold self-start sm:self-auto">
                Total Records: {adminRegisterRows.length}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end pt-1">
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                  Search Reports
                </label>
                <SearchInput
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="RCA ID, Breakdown ID, machine, engineer..."
                  variant="bordered"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                  Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
                >
                  {[
                    'All Status',
                    'Pending Admin Review',
                    'Rejected',
                    'Closed',
                  ].map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                  From Date
                </label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-[#0c1bd6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="w-full h-10 pl-8 pr-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
                  />
                </div>
              </div>

              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                    To Date
                  </label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-[#0c1bd6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="w-full h-10 pl-8 pr-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleResetAdminFilters}
                  title="Refresh & Reset Filters"
                  className="h-10 px-3.5 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isAnyLoading ? 'animate-spin' : ''}`}
                  />
                  <span className="hidden xl:inline">Refresh</span>
                </button>
              </div>
            </div>
          </section>

          {/* Admin RCA Reports Register Table */}
          <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                    <th className="py-3.5 px-5 whitespace-nowrap">RCA ID</th>
                    <th className="py-3.5 px-5 whitespace-nowrap">Breakdown ID</th>
                    <th className="py-3.5 px-5 whitespace-nowrap">Machine ID</th>
                    <th className="py-3.5 px-5 whitespace-nowrap">Machine Name</th>
                    <th className="py-3.5 px-5 whitespace-nowrap">Breakdown Date</th>
                    <th className="py-3.5 px-5 whitespace-nowrap">Attended Engineer</th>
                    <th className="py-3.5 px-5 whitespace-nowrap">RCA Status</th>
                    <th className="py-3.5 px-5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
                  {adminPagination.paginatedItems.map((row) => (
                    <tr
                      key={row.rcaId}
                      className="hover:bg-[#f8fafc]/80 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-extrabold text-[#0f172a] whitespace-nowrap">
                        {row.rcaId}
                      </td>
                      <td className="py-3.5 px-5 font-bold text-[#0f172a] whitespace-nowrap">
                        {row.breakdownId}
                      </td>
                      <td className="py-3.5 px-5 font-bold text-[#0c1bd6] whitespace-nowrap">
                        {row.machineId}
                      </td>
                      <td className="py-3.5 px-5 font-semibold text-[#0f172a] whitespace-nowrap">
                        {row.machineName}
                      </td>
                      <td className="py-3.5 px-5 text-[#475569] whitespace-nowrap">
                        {row.breakdownDate}
                      </td>
                      <td className="py-3.5 px-5 font-medium text-[#334155] whitespace-nowrap">
                        {row.assignedEngineer}
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <StatusBadge
                          status={row.status}
                          variant={RCA_STATUS_VARIANTS[row.status] || 'blue'}
                          showDot
                        />
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/breakdowns/rca/report?rcaId=${encodeURIComponent(row.rcaId)}`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-all cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View Report</span>
                        </button>
                        {isAdminUser && (
                          <>
                            <button
                              type="button"
                              disabled={row.status === 'Closed'}
                              title={
                                row.status === 'Closed'
                                  ? 'Closed RCA reports cannot be edited'
                                  : `Edit ${row.rcaId}`
                              }
                              onClick={() =>
                                navigate(
                                  `/breakdowns/rca/form?rcaId=${encodeURIComponent(row.rcaId)}&edit=1`
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f3f6fb] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteRcaError('');
                                setDeletingRca(row);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                  {isRcaLoading && adminRegisterRows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-sm text-[#64748b]">
                        <span className="inline-flex items-center gap-2 font-semibold">
                          <Loader2 className="w-4 h-4 animate-spin text-[#0c1bd6]" />
                          Loading RCA reports from server...
                        </span>
                      </td>
                    </tr>
                  )}
                  {!isRcaLoading && adminRegisterRows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-sm text-[#64748b]">
                        Pending Engineer RCA submission — no submitted RCA reports yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              currentPage={adminPagination.currentPage}
              totalPages={adminPagination.totalPages}
              totalItems={adminPagination.totalItems}
              startItem={adminPagination.startItem}
              endItem={adminPagination.endItem}
              onPageChange={adminPagination.setCurrentPage}
            />
          </section>

          {/* Admin Delete RCA Confirmation Modal */}
          <Modal
            isOpen={isAdminUser && Boolean(deletingRca)}
            onClose={() => {
              if (!isDeletingRcaRef.current) {
                setDeletingRca(null);
                setDeleteRcaError('');
              }
            }}
            title="Delete RCA Report"
            subtitle={deletingRca ? `RCA ID: ${deletingRca.rcaId}` : ''}
            maxWidth="max-w-md"
          >
            <div className="p-6 space-y-4 text-xs">
              <p className="text-[#334155] font-medium leading-relaxed">
                Are you sure you want to delete RCA report{' '}
                <strong className="text-[#0f172a]">{deletingRca?.rcaId}</strong>{' '}
                (Breakdown{' '}
                <strong className="text-[#0c1bd6]">
                  {deletingRca?.breakdownId}
                </strong>
                , Machine{' '}
                <strong className="text-[#0f172a]">
                  {deletingRca?.machineName}
                </strong>
                )? This action cannot be undone.
              </p>
              {deleteRcaError && (
                <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold">
                  {deleteRcaError}
                </div>
              )}
              <div className="flex justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
                <button
                  type="button"
                  disabled={isDeletingRca}
                  onClick={() => {
                    setDeletingRca(null);
                    setDeleteRcaError('');
                  }}
                  className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeletingRca}
                  onClick={handleConfirmDeleteRca}
                  className="px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isDeletingRca ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isDeletingRca ? 'Deleting...' : 'Delete RCA'}</span>
                </button>
              </div>
            </div>
          </Modal>
        </>
      ) : (
        /* ==================== ENGINEER VIEW: RCA ACTION PLANS ==================== */
        <>
          <section className="bg-white rounded-2xl border border-[#edf1f7] p-5 sm:p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ClipboardCheck className="w-5 h-5 text-[#0c1bd6] shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-lg font-extrabold text-[#0f172a]">
                    RCA Action Plans
                  </h2>
                  <p className="text-xs font-medium text-[#64748b] mt-0.5">
                    Assigned breakdowns with downtime exceeding 30 minutes requiring Root Cause Analysis
                  </p>
                </div>
              </div>
              <span className="px-3.5 py-1.5 rounded-full bg-[#feeceb] text-[#b91c1c] text-xs font-extrabold self-start sm:self-auto">
                {engineerActionPlans.length} Eligible Breakdown
                {engineerActionPlans.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 flex-1">
                <div className="w-full sm:w-72">
                  <SearchInput
                    value={engSearch}
                    onChange={setEngSearch}
                    placeholder="Search breakdown ID, machine..."
                    variant="bordered"
                  />
                </div>
                <select
                  value={engStatusFilter}
                  onChange={(e) => setEngStatusFilter(e.target.value)}
                  className="h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
                >
                  {[
                    'All Status',
                    'RCA Required',
                    'Draft',
                    'Pending Admin Review',
                    'Rejected',
                    'Closed',
                  ].map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleResetEngineerFilters}
                className="h-10 px-4 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isAnyLoading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                    <th className="py-3.5 px-5 whitespace-nowrap">Breakdown ID</th>
                    <th className="py-3.5 px-5 whitespace-nowrap">Machine Name / SR No</th>
                    <th className="py-3.5 px-5 whitespace-nowrap">Start Time</th>
                    <th className="py-3.5 px-5 whitespace-nowrap">Live / Final Downtime</th>
                    <th className="py-3.5 px-5 whitespace-nowrap">Engineer Update</th>
                    <th className="py-3.5 px-5 whitespace-nowrap">RCA Status</th>
                    <th className="py-3.5 px-5 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
                  {engineerPagination.paginatedItems.map((row) => {
                    const isReadOnly =
                      row.rcaStatus === 'Pending Admin Review' ||
                      row.rcaStatus === 'Closed';
                    const hasEngineerUpdate = Boolean(
                      row.attendedBy || row.correctiveAction || row.handoverDateTime
                    );
                    return (
                      <tr
                        key={row.breakdownId}
                        className="hover:bg-[#f8fafc]/80 transition-colors"
                      >
                        <td className="py-3.5 px-5 font-extrabold text-[#0c1bd6] whitespace-nowrap">
                          {row.breakdownId}
                        </td>
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <div className="font-semibold text-[#0f172a]">
                            {row.machineId} — {row.machineName}
                          </div>
                          {row.machineSrNo && (
                            <div className="text-[11px] font-medium text-[#64748b]">
                              SR No: {row.machineSrNo}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-[#475569] whitespace-nowrap">
                          {formatDateTimeDisplay(row.startTime || row.breakdownStartTime)}
                        </td>
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <span className="font-extrabold text-[#dc2626]">
                            {formatDowntime(row.downtimeMins)}
                          </span>
                          <span className="block text-[10px] font-bold text-[#64748b]">
                            {row.isLiveDowntime ? 'Live' : 'Handover Time'}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          {hasEngineerUpdate ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#e8f8ef] text-[#15803d] text-[11px] font-bold">
                              Completed ({row.attendedBy || 'Engineer'})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#fef3c7] text-[#b45309] text-[11px] font-bold">
                              Pending
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <StatusBadge
                            status={row.rcaStatus}
                            variant={RCA_STATUS_VARIANTS[row.rcaStatus] || 'blue'}
                            showDot
                          />
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/breakdowns/rca/form?breakdownId=${encodeURIComponent(
                                  row.breakdownId
                                )}`
                              )
                            }
                            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${isReadOnly
                              ? 'bg-[#f3f6fb] hover:bg-[#e2e8f0] text-[#334155]'
                              : 'bg-[#0c1bd6] hover:bg-[#0915ad] text-white shadow-[0_4px_12px_rgba(12,27,214,0.2)]'
                              }`}
                          >
                            {isReadOnly ? (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                <span>View RCA</span>
                              </>
                            ) : (
                              <>
                                <FileText className="w-3.5 h-3.5" />
                                <span>
                                  {row.rcaStatus === 'Draft' ? 'Continue Draft' : 'Fill RCA'}
                                </span>
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {isAnyLoading && engineerActionPlans.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-[#64748b]">
                        <span className="inline-flex items-center gap-2 font-semibold">
                          <Loader2 className="w-4 h-4 animate-spin text-[#0c1bd6]" />
                          Loading RCA action plans from server...
                        </span>
                      </td>
                    </tr>
                  )}
                  {!isAnyLoading && engineerActionPlans.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-[#64748b]">
                        No pending Major (&gt; 30 mins) breakdowns requiring RCA found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              currentPage={engineerPagination.currentPage}
              totalPages={engineerPagination.totalPages}
              totalItems={engineerPagination.totalItems}
              startItem={engineerPagination.startItem}
              endItem={engineerPagination.endItem}
              onPageChange={engineerPagination.setCurrentPage}
            />
          </section>
        </>
      )}
    </div>
  );
};

export default RCAManagement;
