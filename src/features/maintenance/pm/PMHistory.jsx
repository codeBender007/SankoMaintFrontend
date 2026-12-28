import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Eye,
  RotateCcw,
  ShieldCheck,
  ClipboardCheck,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { useMaintenance } from '../../../context/MaintenanceContext';
import { useMachines } from '../../../context/MachineContext';
import { useAuth } from '../../../context/AuthContext';
import Modal from '../../../components/common/Modal';
import StatusBadge from '../../../components/common/StatusBadge';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';
import loginLogo from '../../../assets/images/login-logo.png';

const HISTORY_ROLES = ['Admin', 'Engineer', 'Technician'];

const HISTORY_FREQUENCY_OPTIONS = [
  'All Frequencies',
  'Daily',
  'Weekly',
  'Monthly',
  'Quarterly',
  'Half-Yearly',
  'Yearly',
];

const normalizeHistoryFrequencyKey = (value) => {
  const cleaned = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+(maintenance|inspection|pm)$/i, '')
    .replace(/\s+/g, ' ');
  if (cleaned === 'd' || cleaned === 'daily') return 'daily';
  if (cleaned === 'w' || cleaned === 'weekly') return 'weekly';
  if (cleaned === 'm' || cleaned === 'monthly') return 'monthly';
  if (cleaned === 'q' || cleaned === 'quarterly') return 'quarterly';
  if (
    cleaned === 'h' ||
    cleaned === 'half-yearly' ||
    cleaned === 'half yearly' ||
    cleaned === 'halfyearly'
  ) {
    return 'half-yearly';
  }
  if (cleaned === 'y' || cleaned === 'yearly') return 'yearly';
  return cleaned;
};

const HISTORY_STATUS_OPTIONS = [
  'All Status',
  'Submitted',
  'Submitted for Engineer Review',
  'Engineer Approved',
  'Pending Admin Approval',
  'Rejected by Engineer',
  'Rejected by Admin',
  'Rejected',
  'Rework Required',
  'Completed',
  'Failed / Pending Admin Review',
  'Closed',
];

const HISTORY_STATUS_VARIANTS = {
  Submitted: 'blue',
  'Submitted for Engineer Review': 'blue',
  'Engineer Approved': 'orange',
  'Pending Admin Approval': 'orange',
  'Rejected by Engineer': 'red',
  'Rejected by Admin': 'red',
  Rejected: 'red',
  'Rework Required': 'red',
  Completed: 'green',
  'Failed / Pending Admin Review': 'red',
  Closed: 'green',
};

const isPendingEngineerCheck = (rec) => {
  const raw = String(rec?.rawStatus || '').trim().toUpperCase();
  const status = String(rec?.pmStatus || '').trim().toLowerCase();
  const rejectedByRole = String(rec?.rejectedByRole || '').trim().toLowerCase();
  if (raw === 'PENDING_ENGINEER_REVIEW') return true;
  if (
    raw === 'PENDING_ADMIN_APPROVAL' ||
    raw === 'PENDING_ADMIN_REVIEW' ||
    raw === 'FAILED_PENDING_ADMIN' ||
    raw === 'APPROVED' ||
    raw === 'CLOSED' ||
    raw === 'COMPLETED' ||
    raw === 'REJECTED'
  ) {
    return false;
  }
  return (
    status === 'submitted for engineer review' ||
    (status === 'submitted' && rejectedByRole !== 'admin')
  );
};

const isPendingAdminApproval = (rec) => {
  const raw = String(rec?.rawStatus || '').trim().toUpperCase();
  const status = String(rec?.pmStatus || '').trim().toLowerCase();
  const rejectedByRole = String(rec?.rejectedByRole || '').trim().toLowerCase();
  if (
    raw === 'PENDING_ADMIN_APPROVAL' ||
    raw === 'PENDING_ADMIN_REVIEW' ||
    raw === 'FAILED_PENDING_ADMIN'
  ) {
    return true;
  }
  if (
    raw === 'PENDING_ENGINEER_REVIEW' ||
    raw === 'APPROVED' ||
    raw === 'CLOSED' ||
    raw === 'COMPLETED' ||
    raw === 'REJECTED'
  ) {
    return false;
  }
  return (
    status === 'engineer approved' ||
    status === 'pending admin approval' ||
    status === 'failed / pending admin review' ||
    (status === 'submitted' && rejectedByRole === 'admin')
  );
};

const PMHistory = () => {
  const navigate = useNavigate();
  const { pmHistory = [], refreshPmChecklists } = useMaintenance();
  const { machineChecksheets = [], refreshInspections } = useMachines();
  const { activeRole: globalRole, user } = useAuth();

  // Re-fetch live PM and Daily/Weekly/Monthly checksheets on mount so returning
  // from checksheet review/approval reflects updated statuses immediately.
  useEffect(() => {
    refreshPmChecklists?.();
    refreshInspections?.();
  }, [refreshPmChecklists, refreshInspections]);

  // Merge submitted/reviewed/closed Daily/Weekly/Monthly checksheets (/api/inspections)
  // with Quarterly/Half-Yearly/Yearly PM history (/api/pm) into one unified PM History list
  const records = useMemo(() => {
    const pmRows = (pmHistory || []).map((r) => ({
      ...r,
      source: 'pm',
    }));

    const inspectionRows = (machineChecksheets || [])
      .filter(
        (rec) =>
          rec &&
          rec.status &&
          !['Scheduled', 'Pending', 'Open', 'In Progress', 'Draft'].includes(
            rec.status
          )
      )
      .map((rec) => {
        const hasNg =
          rec.overallResult === 'Fail' ||
          rec.hasFailures ||
          String(rec.status || '').toLowerCase().includes('fail');
        return {
          source: 'inspection',
          pmId: rec.recordId || rec.scheduleId || '',
          machineId: String(rec.machineId ?? ''),
          machineName: rec.machineName || '',
          line: rec.line || 'Production Line',
          pmType: rec.frequency || 'Daily',
          assignedTechnician: rec.technicianName || 'All Technicians',
          submittedBy: rec.submittedBy || rec.technicianName || '',
          assignedEngineer: rec.engineerName || 'Engineer',
          scheduledDate: rec.scheduledDueDate || rec.monthYear || '',
          inspectionDate: rec.inspectionDate || rec.scheduledDueDate || '',
          submissionDate: rec.submissionDate || rec.submittedAt || '',
          checklistResult: hasNg ? 'Fail' : 'Pass',
          pmStatus: rec.status || 'Closed',
          rawStatus: rec.rawStatus || '',
          rejectedByRole: rec.rejectedByRole || '',
          technicianRemarks: rec.technicianRemarks || rec.remarks || '',
          reviewedBy: rec.reviewedBy || '',
          reviewedAt: rec.reviewedAt || '',
          engineerRemarks: rec.engineerRemarks || '',
          adminRemarks: rec.adminRemarks || '',
          closedBy: rec.closedBy || '',
          closedAt: rec.closedAt || '',
          uploadedImages: [],
          checklistItems: [],
          _inspectionRecord: rec,
        };
      });

    return [...pmRows, ...inspectionRows];
  }, [pmHistory, machineChecksheets]);

  const activeRole = HISTORY_ROLES.includes(globalRole) ? globalRole : '';

  // Filters & Search
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [machineFilter, setMachineFilter] = useState('All Machines');
  const [frequencyFilter, setFrequencyFilter] = useState('All Frequencies');
  const [resultFilter, setResultFilter] = useState('All Results');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [searchQuery, setSearchQuery] = useState('');

  // Details Modal
  const [selectedRecordId, setSelectedRecordId] = useState(null);

  const selectedRecord =
    records.find((r) => r.pmId === selectedRecordId) || null;

  // Dynamic filter options
  const machineOptions = [
    'All Machines',
    ...Array.from(new Set(records.map((r) => r.machineId))).sort(),
  ];

  // Role-based access scoping (strictly from authenticated user & live API records)
  const activeTechName = String(user?.fullName || user?.name || '').trim();

  const hasExactEngineerRecords =
    Boolean(activeTechName) &&
    records.some((rec) => rec.assignedEngineer === activeTechName);

  const roleScopedRecords = records.filter((rec) => {
    if (activeRole === 'Technician') {
      if (!activeTechName) return true;
      const assignedNorm = String(rec.assignedTechnician || '')
        .trim()
        .toLowerCase();
      const isPool =
        !assignedNorm ||
        assignedNorm === 'all technicians' ||
        assignedNorm === 'unassigned';
      return (
        isPool ||
        rec.assignedTechnician === activeTechName ||
        rec.submittedBy === activeTechName
      );
    }
    if (activeRole === 'Engineer') {
      return hasExactEngineerRecords
        ? rec.assignedEngineer === activeTechName
        : true;
    }
    if (activeRole === 'Admin') {
      return true;
    }
    return false;
  });

  // Search & Filter
  const filteredHistory = roleScopedRecords.filter((rec) => {
    const compareDate = rec.scheduledDate;
    const matchesFrom = !dateFrom || compareDate >= dateFrom;
    const matchesTo = !dateTo || compareDate <= dateTo;
    const matchesMachine =
      machineFilter === 'All Machines' || rec.machineId === machineFilter;
    const matchesFrequency =
      frequencyFilter === 'All Frequencies' ||
      normalizeHistoryFrequencyKey(rec.pmType) ===
        normalizeHistoryFrequencyKey(frequencyFilter);
    const matchesResult =
      resultFilter === 'All Results' || rec.checklistResult === resultFilter;
    const matchesStatus =
      statusFilter === 'All Status' || rec.pmStatus === statusFilter;
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      rec.pmId.toLowerCase().includes(query) ||
      rec.machineName.toLowerCase().includes(query) ||
      rec.machineId.toLowerCase().includes(query) ||
      String(rec.pmType || '').toLowerCase().includes(query);

    return (
      matchesFrom &&
      matchesTo &&
      matchesMachine &&
      matchesFrequency &&
      matchesResult &&
      matchesStatus &&
      matchesSearch
    );
  });

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems: paginatedHistory,
    setCurrentPage,
  } = usePagination(
    filteredHistory,
    10,
    `${activeRole}|${dateFrom}|${dateTo}|${machineFilter}|${frequencyFilter}|${resultFilter}|${statusFilter}|${searchQuery}`
  );

  const handleResetFilters = () => {
    setDateFrom('');
    setDateTo('');
    setMachineFilter('All Machines');
    setFrequencyFilter('All Frequencies');
    setResultFilter('All Results');
    setStatusFilter('All Status');
    setSearchQuery('');
  };

  const handleOpenChecksheet = (rec) => {
    if (rec.source === 'inspection') {
      const raw = rec._inspectionRecord || {};
      const params = new URLSearchParams();
      params.set('id', rec.machineId || '');
      if (raw.recordId) params.set('recordId', raw.recordId);
      if (raw.scheduleId) params.set('scheduleId', raw.scheduleId);
      if (raw.taskId) params.set('taskId', raw.taskId);
      if (rec.pmType) params.set('frequency', rec.pmType);
      if (rec.scheduledDate) params.set('dueDate', rec.scheduledDate);
      if (raw.isAuxiliaryPm) params.set('aux', '1');
      params.set('from', 'history');
      navigate(`/machines/checksheet?${params.toString()}`);
      return;
    }
    navigate(
      `/machines/pm-checksheet?pmId=${encodeURIComponent(
        rec.pmId
      )}&from=history`
    );
  };

  return (
    <div className="space-y-5">
      {/* Filters Section */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
              From Date
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
              To Date
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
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
              {machineOptions.map((m) => (
                <option key={m} value={m}>
                  {m}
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
              {HISTORY_FREQUENCY_OPTIONS.map((freq) => (
                <option key={freq} value={freq}>
                  {freq}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
              Checklist Result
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
              PM Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
            >
              {HISTORY_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#f1f5f9]">
          <div className="w-full sm:w-80">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search by PM ID or Machine Name..."
              variant="bordered"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <span className="px-3 py-1.5 rounded-full bg-[#eef4ff] text-[#0c1bd6] text-xs font-bold">
              {filteredHistory.length} Record{filteredHistory.length === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              onClick={handleResetFilters}
              className="h-10 px-4 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </section>

      {/* PM History Table */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                <th className="py-3.5 px-4">PM ID</th>
                <th className="py-3.5 px-4">Machine Name &amp; ID</th>
                <th className="py-3.5 px-4">PM Frequency</th>
                <th className="py-3.5 px-4">Assigned Engineer</th>
                <th className="py-3.5 px-4">Assigned Technician</th>
                <th className="py-3.5 px-4">Scheduled Date</th>
                <th className="py-3.5 px-4">Inspection Date</th>
                <th className="py-3.5 px-4">Submission Date</th>
                <th className="py-3.5 px-4">Checklist Result</th>
                <th className="py-3.5 px-4">PM Status</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
              {paginatedHistory.map((rec) => (
                <tr
                  key={rec.pmId}
                  className="hover:bg-[#f8fafc]/80 transition-colors"
                >
                  <td className="py-3.5 px-4 font-extrabold text-[#0c1bd6] whitespace-nowrap">
                    {rec.pmId}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span className="font-semibold text-[#0f172a] block">
                      {rec.machineName}
                    </span>
                    <span className="text-xs font-bold text-[#64748b]">
                      {rec.machineId}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <span className="px-2.5 py-1 rounded-lg bg-[#f3f6fb] text-[#334155] text-xs font-bold">
                      {rec.pmType ? `${rec.pmType} Maintenance` : '-'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-medium text-[#334155] whitespace-nowrap">
                    {rec.assignedEngineer}
                  </td>
                  <td className="py-3.5 px-4 font-medium text-[#334155] whitespace-nowrap">
                    {rec.assignedTechnician}
                  </td>
                  <td className="py-3.5 px-4 text-[#475569] whitespace-nowrap">
                    {rec.scheduledDate}
                  </td>
                  <td className="py-3.5 px-4 text-[#475569] whitespace-nowrap">
                    {rec.inspectionDate || rec.scheduledDate}
                  </td>
                  <td className="py-3.5 px-4 text-[#64748b] whitespace-nowrap">
                    {rec.submissionDate}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <StatusBadge
                      status={rec.checklistResult}
                      variant={rec.checklistResult === 'Pass' ? 'green' : 'red'}
                      showDot
                    />
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <StatusBadge
                      status={rec.pmStatus}
                      variant={HISTORY_STATUS_VARIANTS[rec.pmStatus] || 'blue'}
                      showDot
                    />
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                    {activeRole === 'Engineer' && isPendingEngineerCheck(rec) ? (
                      <button
                        type="button"
                        onClick={() => handleOpenChecksheet(rec)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>Check Checksheet</span>
                      </button>
                    ) : activeRole === 'Admin' && isPendingAdminApproval(rec) ? (
                      <button
                        type="button"
                        onClick={() => handleOpenChecksheet(rec)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Approve Checksheet</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenChecksheet(rec)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-all cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Checksheet</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}

              {filteredHistory.length === 0 && (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-sm text-[#64748b]">
                    No PM history records match your current search or filters.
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

      {/* View PM Report Modal */}
      <Modal
        isOpen={Boolean(selectedRecord)}
        onClose={() => setSelectedRecordId(null)}
        maxWidth="max-w-3xl"
        scrollable
        headerContent={
          selectedRecord && (
            <div className="flex flex-wrap items-center gap-2.5">
              <img
                src={loginLogo}
                alt="Sanko Gosei"
                className="h-7 w-auto object-contain mix-blend-multiply"
              />
              <span className="px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0c1bd6] text-xs font-extrabold">
                {selectedRecord.pmId}
              </span>
              <StatusBadge
                status={selectedRecord.checklistResult}
                variant={selectedRecord.checklistResult === 'Pass' ? 'green' : 'red'}
                showDot
              />
              <StatusBadge
                status={selectedRecord.pmStatus}
                variant={HISTORY_STATUS_VARIANTS[selectedRecord.pmStatus] || 'blue'}
                showDot
              />
            </div>
          )
        }
      >
        {selectedRecord &&
          (() => {
            const isFailedRecord = selectedRecord.checklistResult === 'Fail';
            const hasRemarks = Boolean(selectedRecord.technicianRemarks?.trim());

            return (
              <div className="p-6 overflow-y-auto space-y-5 text-xs">
                {/* PM Record Summary */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7]">
                  <div className="col-span-2">
                    <p className="text-[#64748b]">Machine</p>
                    <p className="font-extrabold text-[#0f172a] mt-0.5">
                      {selectedRecord.machineId} — {selectedRecord.machineName}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748b]">PM Frequency</p>
                    <p className="font-bold text-[#0c1bd6] mt-0.5">
                      {selectedRecord.pmType}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748b]">Scheduled Date</p>
                    <p className="font-bold text-[#0f172a] mt-0.5">
                      {selectedRecord.scheduledDate}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748b]">Inspection Date</p>
                    <p className="font-bold text-[#0f172a] mt-0.5">
                      {selectedRecord.inspectionDate || selectedRecord.scheduledDate}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748b]">Assigned Technician</p>
                    <p className="font-bold text-[#0f172a] mt-0.5">
                      {selectedRecord.assignedTechnician}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748b]">Assigned Engineer</p>
                    <p className="font-bold text-[#0f172a] mt-0.5">
                      {selectedRecord.assignedEngineer}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#64748b]">Submission Date</p>
                    <p className="font-bold text-[#0c1bd6] mt-0.5">
                      {selectedRecord.submissionDate}
                    </p>
                  </div>
                </div>

                {/* Submitted Checklist Items */}
                <div className="space-y-2">
                  <p className="font-extrabold text-[#0f172a]">
                    Submitted Checklist Items ({selectedRecord.checklistItems.length})
                  </p>
                  <div className="space-y-2">
                    {selectedRecord.checklistItems.map((item, idx) => {
                      const isFail = item.result === 'Fail';
                      return (
                        <div
                          key={item.id || idx}
                          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${isFail
                            ? 'bg-[#feeceb]/50 border-[#fca5a5]'
                            : 'bg-[#f8fafc] border-[#edf1f7]'
                            }`}
                        >
                          <div className="space-y-0.5">
                            <p className="font-bold text-[#0f172a]">
                              {idx + 1}. {item.task}
                            </p>
                            <p className="text-[#64748b]">
                              {item.paramLabel}:{' '}
                              <strong className="text-[#0f172a]">
                                {item.paramValue}
                              </strong>
                              {item.remarks ? ` • ${item.remarks}` : ''}
                            </p>
                          </div>
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold shrink-0 self-start sm:self-center ${isFail
                              ? 'bg-[#dc2626] text-white'
                              : 'bg-[#e8f8ef] text-[#15803d]'
                              }`}
                          >
                            {isFail ? (
                              <XCircle className="w-3 h-3" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3" />
                            )}
                            <span>{item.result}</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Failure / Technician Remarks (shown only when present) */}
                {hasRemarks && (
                  <div>
                    <p className="font-bold text-[#334155] mb-1">
                      {isFailedRecord ? 'Failure Remarks' : 'Remarks'}
                    </p>
                    <p
                      className={`p-3 rounded-xl border ${isFailedRecord
                        ? 'bg-[#feeceb]/40 border-[#fecaca] text-[#991b1b]'
                        : 'bg-[#f8fafc] border-[#edf1f7] text-[#334155]'
                        }`}
                    >
                      {selectedRecord.technicianRemarks}
                    </p>
                  </div>
                )}

                {/* Admin Failure Review & Closure (only for Failed PM records) */}
                {isFailedRecord && (
                  <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#cbd5e1] space-y-2.5">
                    <p className="font-extrabold text-[#0f172a] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#0c1bd6]" />
                      <span>Admin Failure Review</span>
                    </p>
                    {selectedRecord.pmStatus === 'Closed' ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-lg bg-[#e8f8ef] border border-[#bbf7d0]">
                          <div>
                            <p className="text-[#15803d]">Closed By</p>
                            <p className="font-extrabold text-[#0f172a] mt-0.5">
                              {selectedRecord.closedBy}
                            </p>
                          </div>
                          <div>
                            <p className="text-[#15803d]">Closure Date</p>
                            <p className="font-extrabold text-[#0f172a] mt-0.5">
                              {selectedRecord.closedAt}
                            </p>
                          </div>
                        </div>
                        {selectedRecord.adminRemarks && (
                          <div>
                            <p className="text-[#64748b] font-semibold mb-1">
                              Admin Review Remarks
                            </p>
                            <p className="p-3 rounded-lg bg-white border border-[#edf1f7] text-[#334155]">
                              {selectedRecord.adminRemarks}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-[#b91c1c] font-semibold">
                        Pending Admin Review &amp; Closure.
                      </p>
                    )}
                  </div>
                )}

                <div className="flex justify-end pt-2 border-t border-[#f1f5f9]">
                  <button
                    type="button"
                    onClick={() => setSelectedRecordId(null)}
                    className="px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white font-bold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            );
          })()}
      </Modal>
    </div>
  );
};

export default PMHistory;
