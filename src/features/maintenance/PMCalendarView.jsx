import { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Filter,
  Plus,
} from 'lucide-react';
import {
  buildChecksheetIdentityKey,
  getChecksheetCycleKey,
  normalizePmFrequencyKey,
  projectTaskDatesInMonth,
} from './pmScheduleRecurrence';

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

const CALENDAR_FREQUENCIES = [
  'All',
  'Daily',
  'Weekly',
  'Monthly',
  'Quarterly',
  'Half-Yearly',
  'Yearly',
];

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

const resolveNonAuxDailyWeeklyDayStatus = (task, dayNum, isoDate) => {
  const sched = task?._inspectionSchedule;
  const dayStatusMap =
    sched?.dayStatuses && typeof sched.dayStatuses === 'object'
      ? sched.dayStatuses
      : {};
  const verifiedMap =
    sched?.verifiedBy && typeof sched.verifiedBy === 'object'
      ? sched.verifiedBy
      : {};
  const cleanDay = String(Number(dayNum));
  const paddedDay = cleanDay.padStart(2, '0');
  const rawDaySt = String(
    dayStatusMap[cleanDay] ??
      dayStatusMap[paddedDay] ??
      dayStatusMap[isoDate] ??
      ''
  )
    .trim()
    .toUpperCase();

  if (rawDaySt === 'CLOSED' || rawDaySt === 'APPROVED') return 'Closed';
  if (rawDaySt === 'PENDING_ADMIN_APPROVAL') return 'Engineer Approved';
  if (
    rawDaySt === 'PENDING_ENGINEER_REVIEW' ||
    rawDaySt === 'SUBMITTED' ||
    rawDaySt === 'PENDING_REVIEW'
  ) {
    return 'Submitted';
  }
  if (
    rawDaySt === 'REJECTED' ||
    rawDaySt === 'REJECTED_BY_ENGINEER' ||
    rawDaySt === 'REJECTED_BY_ADMIN'
  ) {
    return 'Rejected';
  }
  if (rawDaySt === 'IN_PROGRESS' || rawDaySt === 'DRAFT') return 'In Progress';

  const isDayVerified = Boolean(
    verifiedMap[cleanDay] ?? verifiedMap[paddedDay] ?? verifiedMap[isoDate]
  );
  if (isDayVerified) return 'Engineer Approved';
  return 'Scheduled';
};

const toMonthInputValue = (year, monthIndex) =>
  `${year}-${String(monthIndex + 1).padStart(2, '0')}`;

const parseTaskDateParts = (dateStr) => {
  if (!dateStr) return null;
  const match = String(dateStr)
    .trim()
    .match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
  if (!match) return null;
  return {
    year: Number(match[1]),
    monthIndex: Number(match[2]) - 1,
    day: match[3] ? Number(match[3]) : 1,
  };
};

const PMCalendarView = ({
  pmTasks = [],
  isLoading = false,
  canSchedulePm = false,
  onOpenAddPm,
  onOpenPmChecksheet,
}) => {
  const showInitialSkeleton = isLoading && (pmTasks || []).length === 0;
  const today = useMemo(() => new Date(), []);
  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth();
  const todayDay = today.getDate();

  const [viewYear, setViewYear] = useState(todayYear);
  const [viewMonth, setViewMonth] = useState(todayMonth); // 0-indexed
  const [frequencyFilter, setFrequencyFilter] = useState('All');

  const monthInputValue = toMonthInputValue(viewYear, viewMonth);

  const monthHeading = useMemo(
    () =>
      new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      }),
    [viewYear, viewMonth]
  );

  const handleMonthPickerChange = (value) => {
    const match = String(value || '').match(/^(\d{4})-(\d{2})$/);
    if (!match) return;
    setViewYear(Number(match[1]));
    setViewMonth(Number(match[2]) - 1);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleGoToday = () => {
    setViewYear(todayYear);
    setViewMonth(todayMonth);
  };

  // Collect saved occurrences + auto-projected next-cycle occurrences for the selected month
  // across ALL 6 frequencies (never duplicating already-saved API records)
  const tasksInSelectedMonth = useMemo(() => {
    const targetFreqKey =
      frequencyFilter === 'All' ? '' : normalizePmFrequencyKey(frequencyFilter);

    const eligibleTasks = (pmTasks || []).filter((task) => {
      const taskFreqKey = normalizePmFrequencyKey(task.frequency);
      if (targetFreqKey && taskFreqKey !== targetFreqKey) {
        return false;
      }
      return true;
    });

    const actualItems = [];
    const savedMonthKeys = new Set();
    const savedExactDateKeys = new Set();
    const savedByCycleKey = new Map();

    // Index all saved API records by (machineId, subMachine/aux, frequency, cycleKey)
    // so projected occurrences only reuse a record if it belongs to the EXACT same period.
    eligibleTasks.forEach((task) => {
      const effectiveDate = task.startDate || task.scheduledDate;
      const cycleIdentity = buildChecksheetIdentityKey({
        machineId: task.machineId,
        subMachineId: task.subMachineId ?? task.sub_machine_id,
        auxiliaryType:
          task.auxiliaryType ||
          task._inspectionSchedule?.auxiliaryType ||
          task.subMachineName,
        frequency: task.frequency,
        date: effectiveDate,
      });
      if (cycleIdentity && !savedByCycleKey.has(cycleIdentity)) {
        savedByCycleKey.set(cycleIdentity, task);
      }
    });

    // Pass 1: Actual saved API records whose scheduled start date falls in this month
    eligibleTasks.forEach((task) => {
      const effectiveDate = task.startDate || task.scheduledDate;
      const parts = parseTaskDateParts(effectiveDate);
      if (!parts) return;
      if (parts.year === viewYear && parts.monthIndex === viewMonth) {
        const freqKey = normalizePmFrequencyKey(task.frequency);
        const subId = task.subMachineId ?? task.sub_machine_id ?? '';
        const monthKey = `${String(task.machineId || '').trim()}|${String(subId)}|${freqKey}`;
        const exactIso = `${parts.year}-${String(parts.monthIndex + 1).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
        const isNonAuxDailyWeekly =
          task.source === 'inspection' &&
          !task._inspectionSchedule?.isAuxiliaryPm &&
          (freqKey === 'daily' || freqKey === 'weekly');
        const resolvedActualStatus = isNonAuxDailyWeekly
          ? resolveNonAuxDailyWeeklyDayStatus(task, parts.day, exactIso)
          : task.status;
        savedMonthKeys.add(monthKey);
        savedExactDateKeys.add(`${monthKey}|${exactIso}`);
        actualItems.push({
          ...task,
          status: resolvedActualStatus,
          _calendarDay: parts.day,
          _calendarIsoDate: exactIso,
          _cycleKey: getChecksheetCycleKey(exactIso, task.frequency),
          _isProjected: false,
          _isNewCycle: false,
          _occurrenceKey: `actual-${task.source || 'pm'}-${task.pmId}-${exactIso}`,
        });
      }
    });

    // Pass 2: Projected recurring occurrences in this month
    // - For Daily & Weekly: deduplicate by exact date; same-month days share that month's YYYY-MM record,
    //   while next-month occurrences become fresh blank cycles (never inheriting prior month's status/data).
    // - For Monthly/Quarterly/Half-Yearly/Yearly: skip if a saved API record already exists in this period;
    //   otherwise render as a fresh Scheduled cycle (never inheriting prior period's status/data).
    const projectedSeenKeys = new Set();
    const projectedItems = [];

    eligibleTasks.forEach((task) => {
      const freqKey = normalizePmFrequencyKey(task.frequency);
      const subId = task.subMachineId ?? task.sub_machine_id ?? '';
      const monthKey = `${String(task.machineId || '').trim()}|${String(subId)}|${freqKey}`;
      const isIntraMonthRecurring = freqKey === 'daily' || freqKey === 'weekly';
      if (!isIntraMonthRecurring && savedMonthKeys.has(monthKey)) return;

      const projectedDates = projectTaskDatesInMonth(task, viewYear, viewMonth);
      projectedDates.forEach((occ) => {
        if (!occ.isProjected) return;
        const projKey = `${monthKey}|${occ.isoDate}`;
        if (savedExactDateKeys.has(projKey) || projectedSeenKeys.has(projKey)) {
          return;
        }
        projectedSeenKeys.add(projKey);

        const occCycleIdentity = buildChecksheetIdentityKey({
          machineId: task.machineId,
          subMachineId: task.subMachineId ?? task.sub_machine_id,
          auxiliaryType:
            task.auxiliaryType ||
            task._inspectionSchedule?.auxiliaryType ||
            task.subMachineName,
          frequency: task.frequency,
          date: occ.isoDate,
        });
        const existingPeriodRecord = occCycleIdentity
          ? savedByCycleKey.get(occCycleIdentity) || null
          : null;

        // For non-intra-month frequencies (Monthly/Quarterly/Half-Yearly/Yearly),
        // if an actual record already exists in this cycle, don't duplicate it as projected.
        if (!isIntraMonthRecurring && existingPeriodRecord) {
          return;
        }

        if (existingPeriodRecord) {
          // Same-month Daily/Weekly occurrence shares that month's STD/MNT/F04 sheet;
          // derive its chip status strictly from that specific day's dayStatuses/verifiedBy.
          const isNonAuxDailyWeekly =
            existingPeriodRecord.source === 'inspection' &&
            !existingPeriodRecord._inspectionSchedule?.isAuxiliaryPm &&
            (freqKey === 'daily' || freqKey === 'weekly');
          let dayUiStatus;
          if (isNonAuxDailyWeekly) {
            dayUiStatus = resolveNonAuxDailyWeeklyDayStatus(
              existingPeriodRecord,
              occ.day,
              occ.isoDate
            );
          } else {
            const dayStatusMap =
              existingPeriodRecord._inspectionSchedule?.dayStatuses || {};
            const rawDaySt = String(dayStatusMap[String(occ.day)] || '')
              .trim()
              .toUpperCase();
            dayUiStatus =
              rawDaySt === 'CLOSED'
                ? 'Closed'
                : rawDaySt === 'PENDING_ADMIN_APPROVAL'
                  ? 'Engineer Approved'
                  : rawDaySt === 'PENDING_ENGINEER_REVIEW'
                    ? 'Submitted'
                    : rawDaySt === 'REJECTED' ||
                        rawDaySt === 'REJECTED_BY_ENGINEER' ||
                        rawDaySt === 'REJECTED_BY_ADMIN'
                      ? 'Rejected'
                      : rawDaySt === 'IN_PROGRESS' || rawDaySt === 'DRAFT'
                        ? 'In Progress'
                        : 'Scheduled';
          }

          projectedItems.push({
            ...existingPeriodRecord,
            status: dayUiStatus,
            _calendarDay: occ.day,
            _calendarIsoDate: occ.isoDate,
            _cycleKey: getChecksheetCycleKey(occ.isoDate, task.frequency),
            _isProjected: true,
            _isNewCycle: false,
            _occurrenceKey: `proj-${existingPeriodRecord.source || 'pm'}-${existingPeriodRecord.pmId}-${occ.isoDate}`,
          });
          return;
        }

        // Brand-new period (next month / next quarter / next half-year / next year):
        // Never inherit status, pmId, or checksheet record from an earlier period.
        projectedItems.push({
          ...task,
          pmId: '',
          status: 'Scheduled',
          _sourcePmId: task.pmId,
          _inspectionSchedule: task._inspectionSchedule
            ? {
              ...task._inspectionSchedule,
              recordId: '',
              scheduleId: '',
              inspection_id: null,
              aux_pm_id: null,
              status: 'Scheduled',
            }
            : null,
          _inspectionTask: null,
          _calendarDay: occ.day,
          _calendarIsoDate: occ.isoDate,
          _cycleKey: getChecksheetCycleKey(occ.isoDate, task.frequency),
          _isProjected: true,
          _isNewCycle: true,
          _occurrenceKey: `proj-new-${task.source || 'pm'}-${task.machineId}-${subId}-${freqKey}-${occ.isoDate}`,
        });
      });
    });

    return [...actualItems, ...projectedItems];
  }, [pmTasks, viewYear, viewMonth, frequencyFilter]);

  const tasksByDay = useMemo(() => {
    const map = {};
    tasksInSelectedMonth.forEach((task) => {
      const key = task._calendarDay;
      if (!key) return;
      if (!map[key]) map[key] = [];
      map[key].push(task);
    });
    return map;
  }, [tasksInSelectedMonth]);

  // Build calendar cells (leading blanks + days of month + trailing blanks to complete rows)
  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay(); // 0=Sun..6=Sat
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells = [];

    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ type: 'empty', key: `pre-${i}` });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push({
        type: 'day',
        key: `day-${viewYear}-${viewMonth + 1}-${day}`,
        day,
        isToday:
          viewYear === todayYear &&
          viewMonth === todayMonth &&
          day === todayDay,
        tasks: tasksByDay[day] || [],
      });
    }
    const remainder = cells.length % 7;
    if (remainder !== 0) {
      for (let i = 0; i < 7 - remainder; i += 1) {
        cells.push({ type: 'empty', key: `post-${i}` });
      }
    }
    return cells;
  }, [viewYear, viewMonth, todayYear, todayMonth, todayDay, tasksByDay]);

  return (
    <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
      {/* Calendar Header: Month Title + Status Legend + Prev/Today/Next */}
      <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-[#f1f5f9] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg sm:text-xl font-extrabold text-[#0f172a] tracking-tight">
            {monthHeading}
          </h3>
          <p className="text-xs font-medium text-[#64748b] mt-0.5 flex items-center gap-2">
            {showInitialSkeleton ? (
              <span className="inline-flex items-center gap-1.5 text-[#0c1bd6] font-semibold">
                <span className="w-2 h-2 rounded-full bg-[#0c1bd6] animate-pulse" />
                Loading scheduled PM tasks...
              </span>
            ) : (
              <>
                <span>
                  Showing {tasksInSelectedMonth.length} scheduled PM task
                  {tasksInSelectedMonth.length === 1 ? '' : 's'}
                  {frequencyFilter !== 'All' ? ` (${frequencyFilter})` : ''} — click
                  any chip to view or manage schedule
                </span>
                {isLoading && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0c1bd6] bg-[#eef4ff] px-2 py-0.5 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#0c1bd6] animate-pulse" />
                    Syncing...
                  </span>
                )}
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          {/* Status Legend */}
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11.5px] font-semibold text-[#334155]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0c1bd6]" />
              <span>Scheduled</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#ea580c]" />
              <span>In Progress</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#dc2626]" />
              <span>Failed / Admin Review</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#16a34a]" />
              <span>Completed / Closed</span>
            </span>
          </div>

          {/* Prev / Today / Next */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="w-9 h-9 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleGoToday}
              className="h-9 px-4 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_4px_12px_rgba(12,27,214,0.22)] transition-all cursor-pointer"
            >
              Today
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="w-9 h-9 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Month & Frequency Filter Controls Bar */}
      <div className="px-5 sm:px-6 py-3.5 bg-[#f8fafc] border-b border-[#f1f5f9] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <CalendarIcon className="w-4 h-4 text-[#0c1bd6] shrink-0" />
            <label
              htmlFor="pm-calendar-month-picker"
              className="text-[11px] font-bold text-[#64748b] uppercase tracking-wider whitespace-nowrap"
            >
              Month
            </label>
            <input
              id="pm-calendar-month-picker"
              type="month"
              value={monthInputValue}
              onChange={(e) => handleMonthPickerChange(e.target.value)}
              className="h-9 px-3 bg-white border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
            />
          </div>

          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-[#64748b] shrink-0" />
            <label
              htmlFor="pm-calendar-frequency-filter"
              className="text-[11px] font-bold text-[#64748b] uppercase tracking-wider whitespace-nowrap"
            >
              Frequency
            </label>
            <select
              id="pm-calendar-frequency-filter"
              value={frequencyFilter}
              onChange={(e) => setFrequencyFilter(e.target.value)}
              className="h-9 px-3 bg-white border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
            >
              {CALENDAR_FREQUENCIES.map((freq) => (
                <option key={freq} value={freq}>
                  {freq === 'All' ? 'All Frequencies' : freq}
                </option>
              ))}
            </select>
          </div>
        </div>

        {canSchedulePm && onOpenAddPm && (
          <button
            type="button"
            onClick={onOpenAddPm}
            className="h-9 px-3.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-[0_4px_12px_rgba(12,27,214,0.22)] transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add PM</span>
          </button>
        )}
      </div>

      {/* 7-Column Monthly Grid */}
      <div className="p-4 sm:p-6 overflow-x-auto">
        <div className="min-w-[840px]">
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-2.5 mb-2.5">
            {WEEKDAYS.map((dayName) => (
              <div
                key={dayName}
                className="text-center text-[11px] font-extrabold text-[#64748b] uppercase tracking-wider py-1"
              >
                {dayName}
              </div>
            ))}
          </div>

          {/* Day Cells */}
          <div className="grid grid-cols-7 gap-2.5">
            {calendarCells.map((cell) => {
              if (cell.type === 'empty') {
                return (
                  <div
                    key={cell.key}
                    className="h-[132px] rounded-2xl bg-[#f8fafc]/60 border border-[#f1f5f9]"
                  />
                );
              }

              return (
                <div
                  key={cell.key}
                  className={`h-[132px] rounded-2xl p-2.5 flex flex-col gap-1.5 overflow-hidden transition-colors ${cell.isToday
                    ? 'bg-[#f8fbff] border-2 border-[#0c1bd6] shadow-[0_4px_14px_rgba(12,27,214,0.08)]'
                    : 'bg-white border border-[#eef2f7] hover:border-[#cbd5e1]'
                    }`}
                >
                  <div className="flex items-center justify-between gap-1 shrink-0">
                    <span
                      className={`text-xs font-extrabold leading-none ${cell.isToday
                        ? 'w-6 h-6 rounded-lg bg-[#0c1bd6] text-white inline-flex items-center justify-center'
                        : 'text-[#0f172a] pl-0.5 pt-0.5'
                        }`}
                    >
                      {cell.day}
                    </span>
                    {cell.isToday && (
                      <span className="text-[10px] font-extrabold text-[#0c1bd6] tracking-wider uppercase">
                        TODAY
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-1 flex-1 min-h-0 overflow-y-auto pr-0.5 [scrollbar-width:thin]">
                    {showInitialSkeleton ? (
                      cell.day % 3 === 0 || cell.isToday ? (
                        <>
                          <div className="h-6 w-full rounded-lg bg-[#eef2f7] animate-pulse" />
                          {cell.isToday && (
                            <div className="h-6 w-4/5 rounded-lg bg-[#eef2f7] animate-pulse" />
                          )}
                        </>
                      ) : null
                    ) : (
                      cell.tasks.map((task) => {
                        const style = getChipStyleForStatus(task.status);
                        const label = `${task.machineId || task.pmId}${task.scheduledTime ? ` (${task.scheduledTime})` : ''
                          } • ${task.frequency || 'PM'}`;
                        return (
                          <button
                            key={task._occurrenceKey || `${task.source || 'pm'}-${task.pmId}`}
                            type="button"
                            title={`${task.pmId} — ${task.machineId}${task.machineName ? ` (${task.machineName})` : ''
                              } | ${task.frequency} Maintenance | Status: ${task.status}${task._isProjected
                                ? ` | Next Cycle Projection (${task._calendarIsoDate})`
                                : ''
                              }`}
                            onClick={() => onOpenPmChecksheet(task)}
                            className={`w-full shrink-0 text-left px-2 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${task._isProjected ? 'border-dashed opacity-90' : ''
                              } ${style.chip}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`}
                            />
                            <span className="truncate">{label}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

export default PMCalendarView;
