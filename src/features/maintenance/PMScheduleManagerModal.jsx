import { useMemo, useState } from 'react';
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
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import SearchInput from '../../components/common/SearchInput';
import TablePagination from '../../components/common/TablePagination';
import { usePagination } from '../../hooks/usePagination';
import {
  CHECKLIST_STATUS_VARIANTS,
  PM_STATUSES,
} from './pmChecklistData';

const PM_FREQUENCIES = [
  'Daily',
  'Weekly',
  'Monthly',
  'Quarterly',
  'Half-Yearly',
  'Yearly',
];

const normalizeFrequencyKey = (value) => {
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

const PMScheduleManagerModal = ({
  inline = false,
  isOpen,
  onClose,
  pmTasks,
  isLoading = false,
  errorMessage = '',
  onRefresh,
  canSchedulePm,
  onOpenAddPm,
  onEditPmTask,
  onDeletePmTask,
  onOpenPmChecksheet,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [frequencyFilter, setFrequencyFilter] = useState('All Frequencies');
  const [statusFilter, setStatusFilter] = useState('All Status');

  const filteredSchedules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const targetFreqKey =
      frequencyFilter === 'All Frequencies'
        ? ''
        : normalizeFrequencyKey(frequencyFilter);
    return pmTasks.filter((task) => {
      const matchesFreq =
        !targetFreqKey ||
        normalizeFrequencyKey(task.frequency) === targetFreqKey;
      const matchesStatus =
        statusFilter === 'All Status' || task.status === statusFilter;
      const matchesSearch =
        !q ||
        [
          task.pmId,
          task.machineId,
          task.machineName,
          task.assignedTechnician,
          task.engineer,
          task.frequency,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      return matchesFreq && matchesStatus && matchesSearch;
    });
  }, [pmTasks, frequencyFilter, statusFilter, searchQuery]);

  const pagination = usePagination(
    filteredSchedules,
    8,
    `${searchQuery}|${frequencyFilter}|${statusFilter}`
  );

  const handleClose = () => {
    if (typeof onClose === 'function') onClose();
  };

  const content = (
    <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
      {errorMessage && (
        <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {errorMessage}
          </span>
          {onRefresh && (
            <button
              type="button"
              onClick={() => onRefresh()}
              className="px-2.5 py-1 rounded-lg bg-white border border-[#fecaca] text-[#b91c1c] hover:bg-[#fef2f2] cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      )}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex-1 min-w-0">
          <SearchInput
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by PM ID, Machine, or Assigned Technician..."
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={frequencyFilter}
            onChange={(e) => setFrequencyFilter(e.target.value)}
            className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
          >
            <option value="All Frequencies">All Frequencies</option>
            {PM_FREQUENCIES.map((freq) => (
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
            <option value="All Status">All Status</option>
            {PM_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setFrequencyFilter('All Frequencies');
              setStatusFilter('All Status');
            }}
            className="h-9 px-3 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          {onRefresh && (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => onRefresh()}
              className="h-9 px-3 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </button>
          )}

          {canSchedulePm && onOpenAddPm && (
            <button
              type="button"
              onClick={() => {
                if (!inline) handleClose();
                onOpenAddPm();
              }}
              className="h-9 px-3.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-[0_4px_12px_rgba(12,27,214,0.22)] transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add PM</span>
            </button>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-[#edf1f7] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                <th className="py-3 px-4 whitespace-nowrap">PM ID</th>
                <th className="py-3 px-4 whitespace-nowrap">Machine</th>
                <th className="py-3 px-4 whitespace-nowrap">Assigned Technician</th>
                <th className="py-3 px-4 whitespace-nowrap">Frequency</th>
                <th className="py-3 px-4 whitespace-nowrap">Scheduled Date &amp; Time</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
              {pagination.paginatedItems.map((task) => {
                const canEditTask =
                  canSchedulePm &&
                  (task.status === 'Scheduled' ||
                    task.status === 'In Progress' ||
                    task.status === 'Draft');

                return (
                  <tr key={task.pmId} className="hover:bg-[#f8fafc] transition-colors">
                    <td className="py-3 px-4 font-bold text-[#0f172a] whitespace-nowrap">
                      {task.pmId}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-bold text-[#0c1bd6]">{task.machineId}</p>
                      <p className="text-[11px] text-[#64748b]">{task.machineName}</p>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-semibold text-[#0f172a]">
                        {task.assignedTechnician &&
                          task.assignedTechnician !== 'Unassigned'
                          ? task.assignedTechnician
                          : 'All Technicians'}
                      </p>
                      {task.assignedTechnicianCode && (
                        <p className="text-[11px] text-[#64748b]">
                          {task.assignedTechnicianCode}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusBadge
                        status={task.frequency}
                        variant="blue"
                        className="px-2.5 py-0.5 text-xs"
                      />
                    </td>
                    <td className="py-3 px-4 text-[#475569] font-medium whitespace-nowrap">
                      {task.scheduledDate}
                      {task.scheduledTime ? ` • ${task.scheduledTime}` : ''}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusBadge
                        status={task.status}
                        variant={CHECKLIST_STATUS_VARIANTS[task.status] || 'blue'}
                        showDot
                        className="px-2.5 py-0.5 text-xs"
                      />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      {canEditTask && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (!inline) handleClose();
                              onEditPmTask(task);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          {onDeletePmTask && (
                            <button
                              type="button"
                              onClick={() => onDeletePmTask(task)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (!inline) handleClose();
                          onOpenPmChecksheet(task);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f3f6fb] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold transition-colors cursor-pointer"
                      >
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        <span>Checksheet</span>
                      </button>
                    </td>
                  </tr>
                );
              })}

              {isLoading && filteredSchedules.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-[#64748b]">
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0c1bd6]" />
                      Loading PM schedules from server...
                    </span>
                  </td>
                </tr>
              )}

              {!isLoading && filteredSchedules.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-sm text-[#64748b]"
                  >
                    <CalendarClock className="w-7 h-7 mx-auto mb-2 text-[#cbd5e1]" />
                    {pmTasks.length === 0
                      ? 'No preventive maintenance schedules configured yet.'
                      : frequencyFilter !== 'All Frequencies'
                        ? `No ${frequencyFilter} PM schedules match the current filters.`
                        : 'No PM schedules match the current filters.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {filteredSchedules.length > 0 && (
          <TablePagination
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            startItem={pagination.startItem}
            endItem={pagination.endItem}
            onPageChange={pagination.setCurrentPage}
            itemLabel="schedules"
          />
        )}
      </div>
    </div>
  );

  if (inline) {
    return (
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-5 sm:px-6 pt-5 pb-3 border-b border-[#f1f5f9] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-[#0f172a]">
              Preventive Maintenance Schedules
            </h3>
            <p className="text-xs font-medium text-[#64748b] mt-0.5">
              Manage Daily, Weekly, Monthly, Quarterly, Half-Yearly, and Yearly PM schedules and open digital checksheets
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#eef4ff] text-[#0b57d0] text-xs font-bold self-start sm:self-auto">
            {filteredSchedules.length} Schedule{filteredSchedules.length === 1 ? '' : 's'}
          </span>
        </div>
        {content}
      </section>
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      maxWidth="max-w-5xl"
      title="Preventive Maintenance Schedules"
      subtitle="View and manage scheduled Daily, Weekly, Monthly, Quarterly, Half-Yearly, and Yearly PM tasks"
      scrollable
    >
      {content}
    </Modal>
  );
};

export default PMScheduleManagerModal;
