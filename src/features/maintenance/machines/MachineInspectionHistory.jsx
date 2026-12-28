import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Eye,
  RotateCcw,
  Calendar,
  ShieldCheck,
  Edit3,
  ArrowUpRight,
} from 'lucide-react';
import { useMachines } from '../../../context/MachineContext';
import { useAuth } from '../../../context/AuthContext';
import StatusBadge from '../../../components/common/StatusBadge';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';
import {
  CHECKSHEET_STATUS_VARIANTS,
  getMachineChecksheetPermissions,
  summarizeChecksheetMarks,
} from './checksheetService';
import {
  INSPECTION_FREQUENCIES,
  FREQUENCY_BADGE_VARIANTS,
} from './inspectionScheduleService';

const MachineInspectionHistory = ({ embedded = false }) => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { machines, machineChecksheets } = useMachines();
  const { activeRole, user, hasPermission } = useAuth();

  const perms = getMachineChecksheetPermissions(
    hasPermission,
    activeRole || user?.role || user?.roleName || ''
  );

  const initialMachineParam = searchParams.get('machineId') || 'All Machines';

  const [searchQuery, setSearchQuery] = useState('');
  const [machineFilter, setMachineFilter] = useState(initialMachineParam);
  const [frequencyFilter, setFrequencyFilter] = useState('All Frequencies');
  const [resultFilter, setResultFilter] = useState('All Results');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const isTechnicianOnly =
    perms.canFillAndSubmit &&
    !perms.canManageSchedules &&
    !perms.canEngineerReview &&
    !perms.canAdminApprove;

  // Role-scoped records:
  // - Exclude Draft and non-submitted records; show only Submitted, Engineer Approved, and Closed records
  // - Technicians see only their own submitted/approved/closed records
  const roleScopedRecords = machineChecksheets.filter((rec) => {
    if (
      rec.status !== 'Submitted' &&
      rec.status !== 'Engineer Approved' &&
      rec.status !== 'Rejected' &&
      rec.status !== 'Rejected by Engineer' &&
      rec.status !== 'Rejected by Admin' &&
      rec.status !== 'Closed'
    ) {
      return false;
    }

    if (isTechnicianOnly) {
      const userCode = String(user?.employeeCode || '').trim().toLowerCase();
      const userName = String(user?.fullName || user?.name || '')
        .trim()
        .toLowerCase();
      const recCode = String(rec.submittedByCode || '').trim().toLowerCase();
      const recSubmitter = String(rec.submittedBy || '').trim().toLowerCase();
      const recAssignee = String(rec.assignedTechnician || '')
        .trim()
        .toLowerCase();

      if (
        !recAssignee ||
        recAssignee === 'all technicians' ||
        recAssignee === 'unassigned'
      ) {
        return true;
      }
      if (userCode && recCode) {
        return recCode === userCode;
      }
      if (userName) {
        return recSubmitter === userName || recAssignee === userName;
      }
      return false;
    }

    return true;
  });

  const enrichedRecords = roleScopedRecords.map((rec) => ({
    ...rec,
    summary: summarizeChecksheetMarks(rec.marks),
  }));

  const filteredRecords = enrichedRecords.filter((rec) => {
    const matchesMachine =
      machineFilter === 'All Machines' || rec.machineId === machineFilter;
    const recordFrequency = rec.frequency || 'Unscheduled';
    const matchesFrequency =
      frequencyFilter === 'All Frequencies' ||
      recordFrequency === frequencyFilter;
    const matchesResult =
      resultFilter === 'All Results' || rec.summary.overallResult === resultFilter;
    const matchesFrom = !fromDate || (rec.inspectionDate && rec.inspectionDate >= fromDate);
    const matchesTo = !toDate || (rec.inspectionDate && rec.inspectionDate <= toDate);

    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      [
        rec.recordId,
        rec.machineId,
        rec.machineName,
        rec.frequency,
        rec.assignedTechnician,
        rec.scheduledDueDate,
        rec.submittedBy,
        rec.reviewedBy,
        rec.approvedBy,
        rec.technicianRemarks,
        rec.engineerRemarks,
        rec.adminRemarks,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));

    return (
      matchesMachine &&
      matchesFrequency &&
      matchesResult &&
      matchesFrom &&
      matchesTo &&
      matchesSearch
    );
  });

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems: paginatedRecords,
    setCurrentPage,
  } = usePagination(
    filteredRecords,
    10,
    `${searchQuery}|${machineFilter}|${frequencyFilter}|${resultFilter}|${fromDate}|${toDate}`
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setMachineFilter('All Machines');
    setFrequencyFilter('All Frequencies');
    setResultFilter('All Results');
    setFromDate('');
    setToDate('');
    if (embedded) {
      setSearchParams({ tab: 'inspection' }, { replace: true });
    } else {
      setSearchParams({});
    }
  };

  const handleOpenRecord = (rec) => {
    const params = new URLSearchParams();
    params.set('id', rec.machineId);
    params.set('recordId', rec.recordId);
    if (rec.taskId) params.set('taskId', rec.taskId);
    if (rec.scheduleId) params.set('scheduleId', rec.scheduleId);
    if (rec.frequency) params.set('frequency', rec.frequency);
    if (rec.scheduledDueDate) params.set('dueDate', rec.scheduledDueDate);
    navigate(`/machines/checksheet?${params.toString()}`);
  };

  const getLatestRemark = (rec) => {
    if (rec.adminRemarks) return rec.adminRemarks;
    if (rec.engineerRemarks) return rec.engineerRemarks;
    const firstObs = Object.entries(rec.observations || {}).find(
      ([k, v]) => k.endsWith('-obs') && String(v || '').trim()
    )?.[1];
    return firstObs || '—';
  };

  const renderActionButton = (rec) => {
    if (perms.canFillAndSubmit && rec.status === 'Draft') {
      return (
        <button
          type="button"
          onClick={() => handleOpenRecord(rec)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-all cursor-pointer"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>Continue Draft</span>
        </button>
      );
    }

    if (perms.canEngineerReview && rec.status === 'Submitted') {
      return (
        <button
          type="button"
          onClick={() => handleOpenRecord(rec)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Review &amp; Approve</span>
        </button>
      );
    }

    if (perms.canAdminApprove && rec.status === 'Engineer Approved') {
      return (
        <button
          type="button"
          onClick={() => handleOpenRecord(rec)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-bold shadow-xs transition-all cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Approve &amp; Close</span>
        </button>
      );
    }

    return (
      <button
        type="button"
        onClick={() => handleOpenRecord(rec)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-all cursor-pointer"
      >
        <Eye className="w-3.5 h-3.5" />
        <span>View Checksheet</span>
        <ArrowUpRight className="w-3.5 h-3.5" />
      </button>
    );
  };

  return (
    <div className="space-y-5">
      {!embedded && (
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => navigate('/machines')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#d6deeb] hover:bg-[#f3f6fb] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Machine Status</span>
          </button>
        </div>
      )}

      {/* Search & Filter Controls */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] p-5 sm:p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
              Search Records
            </label>
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Record ID, machine, technician, remarks..."
              variant="bordered"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
              Machine
            </label>
            <select
              value={machineFilter}
              onChange={(e) => setMachineFilter(e.target.value)}
              className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
            >
              <option value="All Machines">All Machines</option>
              {machines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} — {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
              Frequency
            </label>
            <select
              value={frequencyFilter}
              onChange={(e) => setFrequencyFilter(e.target.value)}
              className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
            >
              <option value="All Frequencies">All Frequencies</option>
              {INSPECTION_FREQUENCIES.map((freq) => (
                <option key={freq} value={freq}>
                  {freq}
                </option>
              ))}
              <option value="Unscheduled">Unscheduled</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
              Inspection Result
            </label>
            <select
              value={resultFilter}
              onChange={(e) => setResultFilter(e.target.value)}
              className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
            >
              {['All Results', 'Pass', 'Fail'].map((res) => (
                <option key={res} value={res}>
                  {res}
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
              onClick={handleResetFilters}
              title="Reset Filters"
              className="h-10 px-3.5 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Inspection History Table */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                <th className="py-3.5 px-4 whitespace-nowrap">Record ID</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Machine</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Frequency</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Assigned Technician</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Scheduled Due Date</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Submission Date</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Result</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Engineer Review</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Admin Approval</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Status</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Remarks</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
              {paginatedRecords.map((rec) => (
                <tr key={rec.recordId} className="hover:bg-[#f8fafc] transition-colors">
                  <td className="py-3.5 px-4 font-extrabold text-[#0f172a] whitespace-nowrap">
                    {rec.recordId}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <p className="font-bold text-[#0c1bd6]">{rec.machineId}</p>
                    <p className="text-[11.5px] font-semibold text-[#0f172a]">
                      {rec.machineName}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    {rec.frequency ? (
                      <StatusBadge
                        status={rec.frequency}
                        variant={FREQUENCY_BADGE_VARIANTS[rec.frequency] || 'blue'}
                        className="px-2.5 py-0.5 text-xs"
                      />
                    ) : (
                      <span className="text-xs font-medium text-[#94a3b8]">
                        Unscheduled
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <p className="font-semibold text-[#334155]">
                      {rec.assignedTechnician || rec.submittedBy || '—'}
                    </p>
                    {rec.assignedTechnicianCode && (
                      <p className="text-[11px] text-[#94a3b8]">
                        {rec.assignedTechnicianCode}
                      </p>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-[#334155] font-semibold whitespace-nowrap">
                    {rec.scheduledDueDate || '—'}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <p className="font-semibold text-[#334155]">
                      {rec.submittedAt || rec.inspectionDate || '—'}
                    </p>
                    {rec.submittedBy && (
                      <p className="text-[11px] text-[#94a3b8]">{rec.submittedBy}</p>
                    )}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    {rec.summary.failCount > 0 ? (
                      <StatusBadge
                        status="Fail"
                        label={`Fail (${rec.summary.failCount})`}
                        variant="red"
                      />
                    ) : rec.summary.passCount > 0 || rec.summary.naCount > 0 ? (
                      <StatusBadge status="Pass" label="Pass" variant="green" />
                    ) : (
                      <StatusBadge status="Draft" variant="slate" />
                    )}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    {rec.reviewedBy ? (
                      <>
                        <p className="font-semibold text-[#334155]">{rec.reviewedBy}</p>
                        <p className="text-[11px] text-[#94a3b8]">{rec.reviewedAt}</p>
                      </>
                    ) : (
                      <span className="text-xs text-[#94a3b8]">
                        {rec.status === 'Submitted' ? 'Pending' : '—'}
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    {rec.approvedBy ? (
                      <>
                        <p className="font-semibold text-[#334155]">{rec.approvedBy}</p>
                        <p className="text-[11px] text-[#94a3b8]">{rec.approvedAt}</p>
                      </>
                    ) : (
                      <span className="text-xs text-[#94a3b8]">
                        {rec.status === 'Engineer Approved' ? 'Pending' : '—'}
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <StatusBadge
                      status={rec.status}
                      variant={CHECKSHEET_STATUS_VARIANTS[rec.status] || 'slate'}
                      showDot
                    />
                  </td>
                  <td className="py-3.5 px-4 text-[#475569] max-w-xs">
                    <p className="line-clamp-2 text-xs">{getLatestRemark(rec)}</p>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    {renderActionButton(rec)}
                  </td>
                </tr>
              ))}

              {filteredRecords.length === 0 && (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-sm text-[#64748b]">
                    No Machine Management checksheet records match your current filters.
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
    </div>
  );
};

export default MachineInspectionHistory;
