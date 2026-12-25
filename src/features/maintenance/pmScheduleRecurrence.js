/**
 * Frontend-only Preventive Maintenance scheduling validation & recurrence projection utilities.
 * Strictly pure date math operating on live API data (zero localStorage / mock JSON).
 */

export const normalizePmFrequencyKey = (value) => {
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

export const parseIsoDateUtc = (dateStr) => {
  if (!dateStr) return null;
  const match = String(dateStr)
    .trim()
    .match(/^(\d{4})-(\d{2})(?:-(\d{2}))?/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = match[3] ? Number(match[3]) : 1;
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  // Construct pure local calendar date (no UTC string shift / zero off-by-one)
  return new Date(year, month - 1, day);
};

export const formatUtcDateIso = (dateObj) => {
  if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return '';
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const addMonthsClampedUtc = (dateObj, monthsToAdd, anchorDay = null) => {
  const targetYear = dateObj.getFullYear();
  const targetMonthIndex = dateObj.getMonth() + monthsToAdd;
  const desiredDay = anchorDay ?? dateObj.getDate();
  const firstOfTarget = new Date(targetYear, targetMonthIndex, 1);
  const resolvedYear = firstOfTarget.getFullYear();
  const resolvedMonth = firstOfTarget.getMonth();
  const lastDayOfTarget = new Date(
    resolvedYear,
    resolvedMonth + 1,
    0
  ).getDate();
  return new Date(
    resolvedYear,
    resolvedMonth,
    Math.min(desiredDay, lastDayOfTarget)
  );
};

const addDaysUtc = (dateObj, daysToAdd) =>
  new Date(
    dateObj.getFullYear(),
    dateObj.getMonth(),
    dateObj.getDate() + daysToAdd
  );

/**
 * ISO-8601 week key (Monday–Sunday) as YYYY-Www
 */
const getIsoWeekKey = (dateObj) => {
  const copy = new Date(
    Date.UTC(
      dateObj.getFullYear(),
      dateObj.getMonth(),
      dateObj.getDate()
    )
  );
  const dayNum = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((copy - yearStart) / 86400000 + 1) / 7);
  return `${copy.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
};

/**
 * Returns a canonical cycle/period key for checksheet isolation:
 *  - Daily / Weekly / Monthly (STD/MNT/F04): YYYY-MM (one 1-31 sheet per month)
 *  - Quarterly (STD/MNT/F06): YYYY-Q[1-4]
 *  - Half-Yearly (STD/MNT/F06): YYYY-H[1-2]
 *  - Yearly (STD/MNT/F06): YYYY
 */
export const getChecksheetCycleKey = (dateStr, frequency) => {
  const d = parseIsoDateUtc(dateStr);
  if (!d) return '';
  const freqKey = normalizePmFrequencyKey(frequency);
  const y = d.getFullYear();
  const mIdx = d.getMonth(); // 0..11
  const mStr = String(mIdx + 1).padStart(2, '0');

  switch (freqKey) {
    case 'daily':
    case 'weekly':
    case 'monthly':
      return `${y}-${mStr}`;
    case 'quarterly':
      return `${y}-Q${Math.floor(mIdx / 3) + 1}`;
    case 'half-yearly':
      return `${y}-H${mIdx < 6 ? 1 : 2}`;
    case 'yearly':
      return String(y);
    default:
      return `${y}-${mStr}`;
  }
};

/**
 * Canonical lookup key for a checksheet record:
 *   (machineId, subMachineId / auxiliaryType, frequency, cycleKey)
 */
export const buildChecksheetIdentityKey = ({
  machineId,
  subMachineId = null,
  auxiliaryType = '',
  frequency = '',
  date = '',
} = {}) => {
  const mId = String(machineId ?? '').trim();
  const subKey =
    subMachineId != null && String(subMachineId).trim() !== ''
      ? String(subMachineId).trim().toLowerCase()
      : String(auxiliaryType || '').trim().toLowerCase();
  const freqKey = normalizePmFrequencyKey(frequency);
  const cycleKey = getChecksheetCycleKey(date, frequency);
  if (!mId || !freqKey || !cycleKey) return '';
  return `${mId}|${subKey}|${freqKey}|${cycleKey}`;
};

/**
 * Returns { key, label } identifying the scheduling period for a date + frequency.
 */
export const getSchedulePeriodInfo = (dateStr, frequency) => {
  const d = parseIsoDateUtc(dateStr);
  if (!d) return { key: '', label: '' };
  const freqKey = normalizePmFrequencyKey(frequency);
  const y = d.getFullYear();
  const mIdx = d.getMonth(); // 0..11
  const mStr = String(mIdx + 1).padStart(2, '0');
  const iso = formatUtcDateIso(d);

  switch (freqKey) {
    case 'daily':
      return { key: iso, label: iso };
    case 'weekly': {
      const wk = getIsoWeekKey(d);
      return { key: wk, label: `Week ${wk}` };
    }
    case 'monthly':
      return { key: `${y}-${mStr}`, label: `${y}-${mStr}` };
    case 'quarterly': {
      const q = Math.floor(mIdx / 3) + 1;
      return { key: `${y}-Q${q}`, label: `Q${q} ${y}` };
    }
    case 'half-yearly': {
      const h = mIdx < 6 ? 1 : 2;
      return { key: `${y}-H${h}`, label: `H${h} ${y}` };
    }
    case 'yearly':
      return { key: String(y), label: String(y) };
    default:
      return { key: iso, label: iso };
  }
};

/**
 * Checks whether an existing live API schedule already covers the same machine + frequency + period.
 * Returns { isDuplicate, existingTask, periodLabel }
 */
export const findDuplicatePmSchedule = (
  existingTasks = [],
  { machineId, subMachineId = null, frequency, startDate }
) => {
  const targetMachineId = String(machineId ?? '').trim();
  const targetSubId =
    subMachineId != null && String(subMachineId).trim() !== ''
      ? String(subMachineId).trim()
      : '';
  const targetFreqKey = normalizePmFrequencyKey(frequency);
  const targetDateObj = parseIsoDateUtc(startDate);
  const targetPeriod = getSchedulePeriodInfo(startDate, frequency);

  if (!targetMachineId || !targetFreqKey || !targetDateObj || !targetPeriod.key) {
    return { isDuplicate: false, existingTask: null, periodLabel: '' };
  }

  for (const task of existingTasks || []) {
    if (!task) continue;
    const taskMachineId = String(task.machineId ?? task.machine_id ?? '').trim();
    if (taskMachineId !== targetMachineId) continue;

    const taskSubRaw = task.subMachineId ?? task.sub_machine_id ?? '';
    const taskSubId =
      taskSubRaw != null && String(taskSubRaw).trim() !== ''
        ? String(taskSubRaw).trim()
        : '';
    if (taskSubId !== targetSubId) continue;

    if (normalizePmFrequencyKey(task.frequency) !== targetFreqKey) continue;

    const existingDateStr = task.startDate || task.scheduledDate || '';
    const existingDateObj = parseIsoDateUtc(existingDateStr);
    if (!existingDateObj) continue;

    if (targetFreqKey === 'daily') {
      const existingIso = formatUtcDateIso(existingDateObj);
      const targetIso = formatUtcDateIso(targetDateObj);
      const statusLower = String(task.status || '').trim().toLowerCase();
      const isActiveSchedule =
        statusLower !== 'closed' && statusLower !== 'completed';
      // Block same day OR if an active recurring Daily schedule already starts on or before targetDate
      if (existingIso === targetIso || (isActiveSchedule && existingDateObj <= targetDateObj)) {
        return {
          isDuplicate: true,
          existingTask: task,
          periodLabel:
            existingIso === targetIso
              ? targetIso
              : `active Daily schedule from ${existingIso}`,
        };
      }
      continue;
    }

    const existingPeriod = getSchedulePeriodInfo(existingDateStr, frequency);
    if (existingPeriod.key && existingPeriod.key === targetPeriod.key) {
      return {
        isDuplicate: true,
        existingTask: task,
        periodLabel: targetPeriod.label,
      };
    }
  }

  return { isDuplicate: false, existingTask: null, periodLabel: '' };
};

/**
 * Computes the next cycle date from a given date + frequency:
 * - Daily: +1 day
 * - Weekly: +7 days
 * - Monthly: +1 month (clamped to month end)
 * - Quarterly: +3 months minus 1 day (e.g., 2026-12-23 -> 2027-03-22)
 * - Half-Yearly: +6 months (clamped to month end)
 * - Yearly: +12 months (clamped to month end)
 */
export const getNextCycleDate = (startDateStr, frequency) => {
  const start = parseIsoDateUtc(startDateStr);
  if (!start) return '';
  const freqKey = normalizePmFrequencyKey(frequency);

  switch (freqKey) {
    case 'daily':
      return formatUtcDateIso(addDaysUtc(start, 1));
    case 'weekly':
      return formatUtcDateIso(addDaysUtc(start, 7));
    case 'monthly':
      return formatUtcDateIso(addMonthsClampedUtc(start, 1, start.getDate()));
    case 'quarterly': {
      const plusThreeMonths = addMonthsClampedUtc(start, 3, start.getDate());
      return formatUtcDateIso(addDaysUtc(plusThreeMonths, -1));
    }
    case 'half-yearly':
      return formatUtcDateIso(addMonthsClampedUtc(start, 6, start.getDate()));
    case 'yearly':
      return formatUtcDateIso(addMonthsClampedUtc(start, 12, start.getDate()));
    default:
      return '';
  }
};

/**
 * Projects future recurring occurrence dates of a task that fall inside (viewYear, viewMonth 0-indexed).
 * Strictly NEVER returns dates earlier than the task's startDate.
 * Respects task.stopDate / task.endDate if present.
 */
export const projectTaskDatesInMonth = (task, viewYear, viewMonth) => {
  const startStr = task?.startDate || task?.scheduledDate || '';
  const start = parseIsoDateUtc(startStr);
  if (!start) return [];

  const stopStr = task?.stopDate || task?.endDate || '';
  const stop = stopStr ? parseIsoDateUtc(stopStr) : null;

  const monthStart = new Date(viewYear, viewMonth, 1);
  const monthEnd = new Date(viewYear, viewMonth + 1, 0);

  if (start > monthEnd) return [];
  if (stop && stop < monthStart) return [];

  const freqKey = normalizePmFrequencyKey(task?.frequency);
  const results = [];
  const anchorDay = start.getDate();

  let current = start;
  let step = 0;
  const maxSteps = 400;

  while (current <= monthEnd && step < maxSteps) {
    if (stop && current > stop) break;
    if (current >= start && current >= monthStart && current <= monthEnd) {
      results.push({
        isoDate: formatUtcDateIso(current),
        day: current.getDate(),
        isProjected: step > 0,
      });
    }

    step += 1;
    if (freqKey === 'daily') {
      current = addDaysUtc(start, step);
    } else if (freqKey === 'weekly') {
      current = addDaysUtc(start, step * 7);
    } else if (freqKey === 'monthly') {
      current = addMonthsClampedUtc(start, step, anchorDay);
    } else if (freqKey === 'quarterly') {
      // Each quarterly cycle is +3 months minus 1 day from the previous cycle
      const plusThree = addMonthsClampedUtc(current, 3, current.getDate());
      current = addDaysUtc(plusThree, -1);
    } else if (freqKey === 'half-yearly') {
      current = addMonthsClampedUtc(start, step * 6, anchorDay);
    } else if (freqKey === 'yearly') {
      current = addMonthsClampedUtc(start, step * 12, anchorDay);
    } else {
      break;
    }
  }

  return results;
};

/**
 * Computes the active fillable date window [startDateObj, endDateObj] for any of the 6 frequencies.
 * Uses backend-provided cycle_end_date / window_end / end_date / stop_date if present,
 * otherwise derives the frequency's active cycle window from start_date:
 * - Daily: start_date through start_date + 7 days (e.g., 23rd -> 30th)
 * - Weekly: start_date through start_date + 6 days
 * - Monthly: start_date through next monthly cycle - 1 day
 * - Quarterly: start_date through +3 months - 1 day
 * - Half-Yearly: start_date through +6 months - 1 day
 * - Yearly: start_date through +12 months - 1 day
 */
export const getFillableDateWindow = (record, frequencyOverride = '') => {
  const startRaw =
    record?.start_date ||
    record?.startDate ||
    record?.scheduledDate ||
    record?.scheduledDueDate ||
    record?.date_of_insp ||
    record?.inspectionDate ||
    (record?.monthYear || record?.month_year
      ? `${record.monthYear || record.month_year}-01`
      : '');
  const startObj = parseIsoDateUtc(startRaw);
  if (!startObj) {
    return {
      hasWindow: false,
      startDateObj: null,
      endDateObj: null,
      startIso: '',
      endIso: '',
    };
  }

  const explicitEndRaw =
    record?.cycle_end_date ||
    record?.cycleEndDate ||
    record?.window_end ||
    record?.windowEnd ||
    record?.end_date ||
    record?.endDate ||
    record?.stop_date ||
    record?.stopDate ||
    '';
  const explicitEndObj = explicitEndRaw ? parseIsoDateUtc(explicitEndRaw) : null;

  let endObj = explicitEndObj;
  if (!endObj) {
    const freqKey = normalizePmFrequencyKey(
      frequencyOverride || record?.frequency || ''
    );
    switch (freqKey) {
      case 'daily':
        endObj = addDaysUtc(startObj, 7);
        break;
      case 'weekly':
        endObj = addDaysUtc(startObj, 6);
        break;
      case 'monthly':
        endObj = addDaysUtc(
          addMonthsClampedUtc(startObj, 1, startObj.getDate()),
          -1
        );
        break;
      case 'quarterly':
        endObj = addDaysUtc(
          addMonthsClampedUtc(startObj, 3, startObj.getDate()),
          -1
        );
        break;
      case 'half-yearly':
        endObj = addDaysUtc(
          addMonthsClampedUtc(startObj, 6, startObj.getDate()),
          -1
        );
        break;
      case 'yearly':
        endObj = addDaysUtc(
          addMonthsClampedUtc(startObj, 12, startObj.getDate()),
          -1
        );
        break;
      default:
        endObj = addDaysUtc(startObj, 7);
        break;
    }
  }

  if (endObj < startObj) {
    endObj = startObj;
  }

  return {
    hasWindow: true,
    startDateObj: startObj,
    endDateObj: endObj,
    startIso: formatUtcDateIso(startObj),
    endIso: formatUtcDateIso(endObj),
  };
};

export const isDayInFillWindow = (
  dayNumber,
  sheetYear,
  sheetMonthIndex,
  windowInfo
) => {
  if (!windowInfo?.hasWindow || !windowInfo.startDateObj || !windowInfo.endDateObj) {
    return true;
  }
  const day = Number(dayNumber);
  if (!Number.isFinite(day) || day < 1 || day > 31) return false;
  const maxDayInMonth = new Date(
    Date.UTC(sheetYear, sheetMonthIndex + 1, 0)
  ).getUTCDate();
  if (day > maxDayInMonth) return false;
  const cellDate = new Date(Date.UTC(sheetYear, sheetMonthIndex, day));
  return (
    cellDate.getTime() >= windowInfo.startDateObj.getTime() &&
    cellDate.getTime() <= windowInfo.endDateObj.getTime()
  );
};

export const isIsoDateInFillWindow = (isoDateStr, windowInfo) => {
  if (!windowInfo?.hasWindow || !windowInfo.startDateObj || !windowInfo.endDateObj) {
    return true;
  }
  const target = parseIsoDateUtc(isoDateStr);
  if (!target) return true;
  return (
    target.getTime() >= windowInfo.startDateObj.getTime() &&
    target.getTime() <= windowInfo.endDateObj.getTime()
  );
};

