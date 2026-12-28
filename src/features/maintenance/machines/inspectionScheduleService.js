import { loadFromStorage, saveToStorage } from '../../../utils/storage';
import { formatIsoDate } from './checksheetService';

export const MACHINE_INSPECTION_SCHEDULES_STORAGE_KEY =
  'sanko_gosei_inspection_schedules_v1';

export const INSPECTION_FREQUENCIES = ['Daily', 'Weekly', 'Monthly'];

export const WEEKDAY_OPTIONS = [
  { value: 0, label: 'Sunday', short: 'Sun' },
  { value: 1, label: 'Monday', short: 'Mon' },
  { value: 2, label: 'Tuesday', short: 'Tue' },
  { value: 3, label: 'Wednesday', short: 'Wed' },
  { value: 4, label: 'Thursday', short: 'Thu' },
  { value: 5, label: 'Friday', short: 'Fri' },
  { value: 6, label: 'Saturday', short: 'Sat' },
];

export const TASK_STATUS_VARIANTS = {
  Upcoming: 'blue',
  Pending: 'orange',
  'Rework Required': 'red',
  Submitted: 'orange',
  'Under Review': 'blue',
  Completed: 'green',
  Overdue: 'red',
};

export const FREQUENCY_BADGE_VARIANTS = {
  Daily: 'blue',
  Weekly: 'orange',
  Monthly: 'slate',
};

// Bounded task generation window around today (avoids unlimited task records)
const LOOKBACK_DAYS = 14;
const LOOKAHEAD_DAYS = 30;

export const parseIsoDateLocal = (isoStr) => {
  if (!isoStr || typeof isoStr !== 'string') return null;
  const match = isoStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
};

export const addDaysToDate = (date, days) => {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
};

export const getDaysInMonth = (year, monthIndex) =>
  new Date(year, monthIndex + 1, 0).getDate();

export const getWeekdayLabel = (weekdayValue) => {
  const found = WEEKDAY_OPTIONS.find((w) => w.value === Number(weekdayValue));
  return found ? found.label : '—';
};

export const formatScheduleRuleLabel = (schedule) => {
  if (!schedule) return '—';
  if (schedule.frequency === 'Daily') {
    return 'Every day';
  }
  if (schedule.frequency === 'Weekly') {
    return `Every ${getWeekdayLabel(schedule.weeklyDay)}`;
  }
  if (schedule.frequency === 'Monthly') {
    const dayNum = Number(schedule.monthlyDate);
    return Number.isFinite(dayNum) && dayNum >= 1 && dayNum <= 31
      ? `Day ${dayNum} of every month`
      : 'Monthly';
  }
  return schedule.frequency || '—';
};

export const formatNowTimestamp = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
};

export const isSameTechnician = (assignment, user) => {
  if (!assignment || !user) return false;
  const assignedCode = String(assignment.technicianCode || '').trim().toLowerCase();
  const userCode = String(user.employeeCode || '').trim().toLowerCase();
  if (assignedCode && userCode && assignedCode === userCode) {
    return true;
  }
  const assignedName = String(assignment.technicianName || '').trim().toLowerCase();
  const userName = String(user.name || user.fullName || '').trim().toLowerCase();
  return Boolean(assignedName && userName && assignedName === userName);
};

const getTechnicianIdentityKey = (schedule) => {
  const code = String(schedule?.technicianCode || '').trim().toLowerCase();
  if (code) return `code:${code}`;
  const name = String(schedule?.technicianName || '').trim().toLowerCase();
  return name ? `name:${name}` : '';
};

const datesOverlap = (startA, endA, startB, endB) => {
  const effectiveEndA = endA || '9999-12-31';
  const effectiveEndB = endB || '9999-12-31';
  return startA <= effectiveEndB && startB <= effectiveEndA;
};

// Prevent duplicate active schedules for same machine, technician, frequency, and period
export const findDuplicateActiveSchedule = (
  schedules,
  candidate,
  excludeScheduleId = null
) => {
  if (!candidate?.isActive) return null;
  const candidateTechKey = getTechnicianIdentityKey(candidate);

  return (
    schedules.find((existing) => {
      if (!existing.isActive) return false;
      if (excludeScheduleId && existing.scheduleId === excludeScheduleId) {
        return false;
      }
      if (existing.machineId !== candidate.machineId) return false;
      if (getTechnicianIdentityKey(existing) !== candidateTechKey) return false;
      if (existing.frequency !== candidate.frequency) return false;

      if (
        candidate.frequency === 'Weekly' &&
        Number(existing.weeklyDay) !== Number(candidate.weeklyDay)
      ) {
        return false;
      }
      if (
        candidate.frequency === 'Monthly' &&
        Number(existing.monthlyDate) !== Number(candidate.monthlyDate)
      ) {
        return false;
      }

      return datesOverlap(
        existing.startDate || '0000-01-01',
        existing.endDate || '',
        candidate.startDate || '0000-01-01',
        candidate.endDate || ''
      );
    }) || null
  );
};

const isValidScheduleRecord = (item) =>
  Boolean(
    item &&
      typeof item === 'object' &&
      typeof item.scheduleId === 'string' &&
      item.scheduleId.trim() &&
      typeof item.machineId === 'string' &&
      item.machineId.trim() &&
      INSPECTION_FREQUENCIES.includes(item.frequency) &&
      typeof item.startDate === 'string' &&
      parseIsoDateLocal(item.startDate)
  );

export const inspectionScheduleService = {
  getAll() {
    const stored = loadFromStorage(MACHINE_INSPECTION_SCHEDULES_STORAGE_KEY, null);
    if (!Array.isArray(stored)) return [];

    const seen = new Set();
    return stored.filter((item) => {
      if (!isValidScheduleRecord(item) || seen.has(item.scheduleId)) {
        return false;
      }
      seen.add(item.scheduleId);
      return true;
    });
  },

  saveAll(schedules) {
    saveToStorage(MACHINE_INSPECTION_SCHEDULES_STORAGE_KEY, schedules);
  },

  generateNextScheduleId(schedules) {
    const maxNum = schedules.reduce((max, sch) => {
      const match = String(sch.scheduleId || '').match(/INSP-SCH-(\d+)/);
      const num = match ? parseInt(match[1], 10) : 0;
      return Math.max(max, num);
    }, 0);
    return `INSP-SCH-${String(maxNum + 1).padStart(3, '0')}`;
  },
};

export const buildInspectionTaskId = (scheduleId, dueDate) =>
  `${scheduleId}__${dueDate}`;

// Calculate due dates for a single active schedule within [windowStart, windowEnd]
// Default behavior: Daily runs on every calendar day (no working-day/holiday calendar exists in project).
// Monthly safely clamps configured dates (e.g. 31 -> 28/29 in Feb, 30 in Apr).
const getScheduledDueDatesInWindow = (schedule, windowStart, windowEnd) => {
  const startDate = parseIsoDateLocal(schedule.startDate);
  if (!startDate) return [];

  const endDate = schedule.endDate ? parseIsoDateLocal(schedule.endDate) : null;
  const effectiveStart = startDate > windowStart ? startDate : windowStart;
  const effectiveEnd = endDate && endDate < windowEnd ? endDate : windowEnd;

  if (effectiveStart > effectiveEnd) return [];

  const dueDates = [];

  if (schedule.frequency === 'Daily') {
    let cursor = new Date(
      effectiveStart.getFullYear(),
      effectiveStart.getMonth(),
      effectiveStart.getDate()
    );
    while (cursor <= effectiveEnd) {
      dueDates.push(formatIsoDate(cursor));
      cursor = addDaysToDate(cursor, 1);
    }
    return dueDates;
  }

  if (schedule.frequency === 'Weekly') {
    const targetDay =
      schedule.weeklyDay !== null && schedule.weeklyDay !== undefined
        ? Number(schedule.weeklyDay)
        : startDate.getDay();
    if (!Number.isInteger(targetDay) || targetDay < 0 || targetDay > 6) {
      return [];
    }
    let cursor = new Date(
      effectiveStart.getFullYear(),
      effectiveStart.getMonth(),
      effectiveStart.getDate()
    );
    const diff = (targetDay - cursor.getDay() + 7) % 7;
    cursor = addDaysToDate(cursor, diff);
    while (cursor <= effectiveEnd) {
      dueDates.push(formatIsoDate(cursor));
      cursor = addDaysToDate(cursor, 7);
    }
    return dueDates;
  }

  if (schedule.frequency === 'Monthly') {
    const targetDayOfMonth =
      schedule.monthlyDate !== null && schedule.monthlyDate !== undefined
        ? Number(schedule.monthlyDate)
        : startDate.getDate();
    if (
      !Number.isInteger(targetDayOfMonth) ||
      targetDayOfMonth < 1 ||
      targetDayOfMonth > 31
    ) {
      return [];
    }

    let year = effectiveStart.getFullYear();
    let month = effectiveStart.getMonth();
    const endYear = effectiveEnd.getFullYear();
    const endMonth = effectiveEnd.getMonth();

    while (year < endYear || (year === endYear && month <= endMonth)) {
      const daysInMonth = getDaysInMonth(year, month);
      const safeDay = Math.min(targetDayOfMonth, daysInMonth);
      const occurrence = new Date(year, month, safeDay);
      if (occurrence >= effectiveStart && occurrence <= effectiveEnd) {
        dueDates.push(formatIsoDate(occurrence));
      }
      month += 1;
      if (month > 11) {
        month = 0;
        year += 1;
      }
    }
    return dueDates;
  }

  return [];
};

const deriveTaskStatus = (dueDateIso, todayIso, linkedChecksheet) => {
  if (linkedChecksheet) {
    if (linkedChecksheet.status === 'Closed') return 'Completed';
    if (linkedChecksheet.status === 'Engineer Approved') return 'Under Review';
    if (linkedChecksheet.status === 'Submitted') return 'Submitted';
    if (linkedChecksheet.status === 'Rework Required') return 'Rework Required';
    // Draft never marks a task Completed
    if (dueDateIso < todayIso) return 'Overdue';
    return dueDateIso > todayIso ? 'Upcoming' : 'Pending';
  }

  if (dueDateIso < todayIso) return 'Overdue';
  if (dueDateIso === todayIso) return 'Pending';
  return 'Upcoming';
};

// Deterministically generate bounded inspection tasks from schedules + persisted checksheets
// Prevents duplicate tasks and preserves completion/approval status across refreshes.
export const generateInspectionTasks = (
  schedules = [],
  checksheets = [],
  referenceDate = new Date()
) => {
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const todayIso = formatIsoDate(today);
  const windowStart = addDaysToDate(today, -LOOKBACK_DAYS);
  const windowEnd = addDaysToDate(today, LOOKAHEAD_DAYS);

  const checksheetByTaskId = new Map();
  for (const rec of checksheets) {
    if (rec?.taskId && !checksheetByTaskId.has(rec.taskId)) {
      checksheetByTaskId.set(rec.taskId, rec);
    }
  }

  const tasksById = new Map();

  // 1. Generate tasks for all active schedules within the bounded window
  for (const schedule of schedules) {
    if (!schedule.isActive) continue;
    const dueDates = getScheduledDueDatesInWindow(schedule, windowStart, windowEnd);

    for (const dueDate of dueDates) {
      const taskId = buildInspectionTaskId(schedule.scheduleId, dueDate);
      if (tasksById.has(taskId)) continue;

      const linkedChecksheet = checksheetByTaskId.get(taskId) || null;
      const status = deriveTaskStatus(dueDate, todayIso, linkedChecksheet);

      tasksById.set(taskId, {
        taskId,
        scheduleId: schedule.scheduleId,
        machineId: schedule.machineId,
        machineName: schedule.machineName,
        technicianId: schedule.technicianId || null,
        technicianCode: schedule.technicianCode || '',
        technicianName: schedule.technicianName || '',
        frequency: schedule.frequency,
        scheduledDueDate: dueDate,
        isDueToday: dueDate === todayIso,
        hasDraft: linkedChecksheet?.status === 'Draft',
        status,
        checksheetRecordId: linkedChecksheet?.recordId || null,
        checksheetStatus: linkedChecksheet?.status || null,
        submittedAt: linkedChecksheet?.submittedAt || '',
        reviewedBy: linkedChecksheet?.reviewedBy || '',
        approvedBy: linkedChecksheet?.approvedBy || '',
      });
    }
  }

  // 2. Include any already-created checksheet tasks (e.g. from deactivated schedules or older dates)
  for (const rec of checksheets) {
    if (!rec?.taskId || tasksById.has(rec.taskId)) continue;
    const dueDate = rec.scheduledDueDate || rec.inspectionDate || todayIso;
    const status = deriveTaskStatus(dueDate, todayIso, rec);

    tasksById.set(rec.taskId, {
      taskId: rec.taskId,
      scheduleId: rec.scheduleId || '',
      machineId: rec.machineId,
      machineName: rec.machineName,
      technicianId: rec.assignedTechnicianId || null,
      technicianCode: rec.assignedTechnicianCode || rec.submittedByCode || '',
      technicianName: rec.assignedTechnician || rec.submittedBy || '',
      frequency: rec.frequency || 'Daily',
      scheduledDueDate: dueDate,
      isDueToday: dueDate === todayIso,
      hasDraft: rec.status === 'Draft',
      status,
      checksheetRecordId: rec.recordId,
      checksheetStatus: rec.status,
      submittedAt: rec.submittedAt || '',
      reviewedBy: rec.reviewedBy || '',
      approvedBy: rec.approvedBy || '',
    });
  }

  // Sort: Overdue first, then Pending (Due Today), Submitted, Under Review, Upcoming, Completed
  const statusPriority = {
    Overdue: 0,
    Pending: 1,
    Submitted: 2,
    'Under Review': 3,
    Upcoming: 4,
    Completed: 5,
  };

  return Array.from(tasksById.values()).sort((a, b) => {
    const pDiff = (statusPriority[a.status] ?? 9) - (statusPriority[b.status] ?? 9);
    if (pDiff !== 0) return pDiff;
    return String(a.scheduledDueDate).localeCompare(String(b.scheduledDueDate));
  });
};
