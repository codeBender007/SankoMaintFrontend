import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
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
import { getNextCycleDate } from './pmScheduleRecurrence';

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

const getChipStyleForStatus = (status) => {
  const s = String(status || '').trim().toLowerCase();
  if (s === 'closed' || s === 'completed') {
    return {
      chip: 'bg-[#e8f8ef] hover:bg-[#d1f2df] text-[#15803d] border-[#bbf7d0]',
      dot: 'bg-[#16a34a]',
    };
  }
  if (
    s.includes('fail') ||
    s.includes('reject') ||
    s.includes('rework') ||
    s.includes('admin') ||
    s === 'engineer approved'
  ) {
    return {
      chip: 'bg-[#feeceb] hover:bg-[#fdd8d5] text-[#b91c1c] border-[#fecaca]',
      dot: 'bg-[#dc2626]',
    };
  }
  if (s === 'in progress' || s === 'draft' || s.includes('submitted')) {
    return {
      chip: 'bg-[#fff4e5] hover:bg-[#ffe8cc] text-[#c2410c] border-[#fed7aa]',
      dot: 'bg-[#ea580c]',
    };
  }
  return {
    chip: 'bg-[#eef4ff] hover:bg-[#dce8ff] text-[#0c1bd6] border-[#c7d9ff]',
    dot: 'bg-[#0c1bd6]',
  };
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
          task.mainMachine,
          task.line,
          task.machineName,
          task.subMachineName,
          task.subCategory,
          task.frequency,
          task.startDate,
          task.scheduledDate,
          task.stopDate,
          task.endDate,
        ]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      return matchesFreq && matchesStatus && matchesSearch;
    });
  }, [pmTasks, frequencyFilter, statusFilter, searchQuery]);

  // Group filtered schedules by machine + auxiliary machine into ONE row per equipment (newest-first)
  const groupedMachineRows = useMemo(() => {
    const groupMap = new Map();

    filteredSchedules.forEach((task) => {
      const baseMachineKey = String(
        task.machineId || task.machineName || task.pmId || ''
      )
        .trim()
        .toLowerCase();
      if (!baseMachineKey) return;
      const auxKey = String(
        task.subMachineId ?? task.sub_machine_id ?? task.subMachineName ?? task.sub_machine_name ?? ''
      )
        .trim()
        .toLowerCase();
      const machineKey = auxKey ? `${baseMachineKey}::aux::${auxKey}` : baseMachineKey;

      const createdTs = Number(task.createdAt || task.pm_id || task.daily_pm_id || 0) || 0;
      const freqKey = normalizeFrequencyKey(task.frequency);
      const resolvedMainMachine = String(
        task.mainMachine || task.main_machine || task.line || ''
      ).trim();
      const resolvedSubMachineName = String(
        task.subMachineName || task.sub_machine_name || ''
      ).trim();
      const resolvedSubCategory = String(
        task.subCategory || task.sub_category || ''
      ).trim();

      if (!groupMap.has(machineKey)) {
        groupMap.set(machineKey, {
          machineKey,
          machineId: task.machineId || '',
          mainMachine: resolvedMainMachine,
          machineName: task.machineName || '',
          subMachineId: task.subMachineId ?? task.sub_machine_id ?? null,
          subMachineName: resolvedSubMachineName,
          subCategory: resolvedSubCategory,
          line: task.line || '',
          latestCreatedAt: createdTs,
          tasks: [],
          byFrequency: {
            daily: [],
            weekly: [],
            monthly: [],
            quarterly: [],
            'half-yearly': [],
            yearly: [],
          },
        });
      }

      const group = groupMap.get(machineKey);
      group.tasks.push(task);
      if (createdTs > group.latestCreatedAt) {
        group.latestCreatedAt = createdTs;
      }
      if (!group.mainMachine && resolvedMainMachine) {
        group.mainMachine = resolvedMainMachine;
      }
      if (!group.machineName && task.machineName) {
        group.machineName = task.machineName;
      }
      if (!group.subMachineName && resolvedSubMachineName) {
        group.subMachineName = resolvedSubMachineName;
      }
      if (!group.subCategory && resolvedSubCategory) {
        group.subCategory = resolvedSubCategory;
      }
      if (!group.line && task.line) {
        group.line = task.line;
      }
      if (group.byFrequency[freqKey]) {
        group.byFrequency[freqKey].push(task);
      }
    });

    return Array.from(groupMap.values())
      .map((group) => {
        const sortedTasks = [...group.tasks].sort(
          (a, b) => (Number(b.createdAt || 0) || 0) - (Number(a.createdAt || 0) || 0)
        );
        const startDates = sortedTasks
          .map((t) => String(t.startDate || t.scheduledDate || '').trim())
          .filter(Boolean)
          .sort();
        const stopDates = sortedTasks
          .map((t) => String(t.stopDate || t.endDate || '').trim())
          .filter(Boolean)
          .sort();

        const startDateDisplay =
          startDates.length > 0 ? startDates[0] : '-';
        const stopDateDisplay =
          stopDates.length > 0 ? stopDates[stopDates.length - 1] : '-';

        const uniqueStatuses = Array.from(
          new Set(sortedTasks.map((t) => t.status).filter(Boolean))
        );

        const sortedByFrequency = {};
        Object.entries(group.byFrequency).forEach(([k, list]) => {
          sortedByFrequency[k] = [...list].sort(
            (a, b) => (Number(b.createdAt || 0) || 0) - (Number(a.createdAt || 0) || 0)
          );
        });

        return {
          ...group,
          tasks: sortedTasks,
          byFrequency: sortedByFrequency,
          startDateDisplay,
          stopDateDisplay,
          statuses: uniqueStatuses,
          latestStatus: sortedTasks[0]?.status || 'Scheduled',
        };
      })
      .sort((a, b) => b.latestCreatedAt - a.latestCreatedAt);
  }, [filteredSchedules]);

  const pagination = usePagination(
    groupedMachineRows,
    8,
    `${searchQuery}|${frequencyFilter}|${statusFilter}`
  );

  const localTodayIso = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, []);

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
            placeholder="Search by Main Machine, Machine ID, Machine Name, Auxiliary Machine, PM ID, or Frequency..."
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
                <th className="py-3 px-3 text-center whitespace-nowrap w-14">S.No</th>
                <th className="py-3 px-4 whitespace-nowrap">Machine ID</th>
                <th className="py-3 px-4 whitespace-nowrap">Main Machine</th>
                <th className="py-3 px-4 whitespace-nowrap">Machine Name</th>
                <th className="py-3 px-4 whitespace-nowrap">Auxiliary Machine</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Daily</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Weekly</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Monthly</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Quarterly</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Half-Yearly</th>
                <th className="py-3 px-3 text-center whitespace-nowrap">Yearly</th>
                <th className="py-3 px-4 whitespace-nowrap">Start Date</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
              {pagination.paginatedItems.map((group, rowIdx) => {
                const serialNo = (pagination.startItem || 1) + rowIdx;
                const auxiliaryLabel = group.subMachineName
                  ? group.subCategory
                    ? `${group.subMachineName} — ${group.subCategory}`
                    : group.subMachineName
                  : '—';
                return (
                  <tr key={group.machineKey} className="h-[76px] hover:bg-[#f8fafc] transition-colors align-middle">
                    <td className="py-1.5 px-3 text-center font-bold text-[#64748b] whitespace-nowrap">
                      {serialNo}
                    </td>
                    <td className="py-1.5 px-4 whitespace-nowrap">
                      <div className="h-[64px] max-h-[64px] overflow-hidden flex flex-col justify-center">
                        <p className="font-bold text-[#0c1bd6] leading-tight">{group.machineId || '-'}</p>
                        {group.tasks.length > 1 && (
                          <span className="inline-block w-fit mt-1 px-2 py-0.5 rounded-full bg-[#f1f5f9] text-[#475569] text-[10px] font-bold leading-none">
                            {group.tasks.length} schedules
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-1.5 px-4 font-semibold text-[#334155] whitespace-nowrap">
                      <div className="h-[64px] max-h-[64px] overflow-hidden flex items-center">
                        <span
                          className="truncate max-w-[180px]"
                          title={group.mainMachine || '—'}
                        >
                          {group.mainMachine || '—'}
                        </span>
                      </div>
                    </td>
                    <td className="py-1.5 px-4 font-bold text-[#0f172a] whitespace-nowrap">
                      <div className="h-[64px] max-h-[64px] overflow-hidden flex items-center">
                        <span
                          className="truncate max-w-[180px]"
                          title={group.machineName || '—'}
                        >
                          {group.machineName || '—'}
                        </span>
                      </div>
                    </td>
                    <td className="py-1.5 px-4 whitespace-nowrap">
                      <div className="h-[64px] max-h-[64px] overflow-hidden flex items-center">
                        {group.subMachineName ? (
                          <span
                            className="truncate max-w-[200px] px-2 py-0.5 rounded-lg bg-[#f3f6fb] text-[#0f172a] text-xs font-bold"
                            title={auxiliaryLabel}
                          >
                            {auxiliaryLabel}
                          </span>
                        ) : (
                          <span className="text-[#94a3b8] font-medium">—</span>
                        )}
                      </div>
                    </td>
                    {PM_FREQUENCIES.map((freqCol) => {
                      const freqKey = normalizeFrequencyKey(freqCol);
                      const freqTasks = group.byFrequency[freqKey] || [];
                      // Collapse recurring schedule rows for the same machine + frequency into ONE single badge
                      const rawPrimaryTask =
                        freqTasks.find((t) => {
                          const s = String(t.status || '').trim().toLowerCase();
                          return s !== 'closed' && s !== 'completed';
                        }) ||
                        freqTasks[0] ||
                        null;

                      // If the latest cycle is already Closed/Completed AND the next cycle date has arrived
                      // (nextCycle <= today), roll over to a fresh blank Scheduled occurrence for the new cycle.
                      const primaryTask = (() => {
                        if (!rawPrimaryTask) return null;
                        const stLower = String(rawPrimaryTask.status || '')
                          .trim()
                          .toLowerCase();
                        if (stLower !== 'closed' && stLower !== 'completed') {
                          return rawPrimaryTask;
                        }
                        const baseDate =
                          rawPrimaryTask.startDate ||
                          rawPrimaryTask.scheduledDate ||
                          '';
                        let candidateNext = getNextCycleDate(baseDate, freqCol);
                        if (!candidateNext || candidateNext > localTodayIso) {
                          return rawPrimaryTask;
                        }
                        // Advance to the most recent due cycle <= today (max 60 steps safety guard)
                        let latestDue = candidateNext;
                        for (let step = 0; step < 60; step += 1) {
                          const following = getNextCycleDate(latestDue, freqCol);
                          if (!following || following > localTodayIso) break;
                          latestDue = following;
                        }
                        return {
                          ...rawPrimaryTask,
                          pmId: '',
                          status: 'Scheduled',
                          startDate: latestDue,
                          scheduledDate: latestDue,
                          _sourcePmId: rawPrimaryTask.pmId,
                          _calendarIsoDate: latestDue,
                          _isProjected: true,
                          _isNewCycle: true,
                        };
                      })();

                      return (
                        <td
                          key={freqCol}
                          className="py-1.5 px-2.5 text-center whitespace-nowrap align-middle"
                        >
                          <div className="h-[64px] max-h-[64px] overflow-y-auto pr-1 [scrollbar-width:thin] flex flex-col justify-center items-center gap-1">
                            {primaryTask ? (() => {
                              const chipStyle = getChipStyleForStatus(primaryTask.status);
                              const canDeleteTask =
                                canSchedulePm &&
                                Boolean(onDeletePmTask) &&
                                !primaryTask._isNewCycle &&
                                (primaryTask.status === 'Scheduled' ||
                                  primaryTask.status === 'In Progress' ||
                                  primaryTask.status === 'Draft');
                              const taskDate =
                                primaryTask.startDate || primaryTask.scheduledDate || '';
                              const taskStop =
                                primaryTask.stopDate || primaryTask.endDate || '';
                              const nextCycle = getNextCycleDate(taskDate, freqCol);
                              const displayCode =
                                primaryTask.pmId || 'New Cycle';
                              return (
                                <div className="inline-flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    title={`Open ${freqCol} Maintenance checksheet (${displayCode} • ${taskDate}${taskStop ? ` to ${taskStop}` : ''
                                      }${nextCycle ? ` • Next Cycle: ${nextCycle}` : ''
                                      }${freqTasks.length > 1
                                        ? ` • ${freqTasks.length} scheduled cycles`
                                        : ''
                                      } • ${primaryTask.status})`}
                                    onClick={() => {
                                      if (!inline) handleClose();
                                      onOpenPmChecksheet(primaryTask);
                                    }}
                                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${primaryTask._isNewCycle ? 'border-dashed' : ''
                                      } ${chipStyle.chip}`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${chipStyle.dot}`}
                                    />
                                    <span>
                                      {displayCode}
                                      {taskDate ? ` • ${taskDate}` : ''}
                                    </span>
                                  </button>
                                  {canDeleteTask && (
                                    <button
                                      type="button"
                                      aria-label={`Delete schedule ${primaryTask.pmId}`}
                                      title={`Delete ${primaryTask.pmId}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onDeletePmTask(primaryTask);
                                      }}
                                      className="p-1 rounded-lg bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              );
                            })() : (
                              <span className="text-[#cbd5e1] font-bold">-</span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                    <td className="py-1.5 px-4 text-[#475569] font-medium whitespace-nowrap">
                      {group.startDateDisplay}
                    </td>
                    <td className="py-1.5 px-4 whitespace-nowrap align-middle">
                      <div className="h-[64px] max-h-[64px] overflow-y-auto pr-1 [scrollbar-width:thin] flex flex-col justify-center items-start gap-1">
                        {group.statuses.map((st) => (
                          <StatusBadge
                            key={st}
                            status={st}
                            variant={CHECKLIST_STATUS_VARIANTS[st] || 'blue'}
                            showDot
                            className="px-2.5 py-0.5 text-xs shrink-0"
                          />
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {isLoading && groupedMachineRows.length === 0 && (
                <tr>
                  <td colSpan={13} className="py-10 text-center text-sm text-[#64748b]">
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0c1bd6]" />
                      Loading PM schedules from server...
                    </span>
                  </td>
                </tr>
              )}

              {!isLoading && groupedMachineRows.length === 0 && (
                <tr>
                  <td
                    colSpan={13}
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

        {groupedMachineRows.length > 0 && (
          <TablePagination
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            startItem={pagination.startItem}
            endItem={pagination.endItem}
            onPageChange={pagination.setCurrentPage}
            itemLabel="machines"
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
