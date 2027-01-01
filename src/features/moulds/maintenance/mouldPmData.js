/**
 * Moulds Preventive Maintenance (PM) constants, status styles,
 * empty checkpoint placeholders, and 3-frequency recurrence helpers.
 *
 * Frequencies strictly supported for Moulds PM:
 *   - Daily
 *   - Quarterly
 *   - Yearly
 */

export const MOULD_PM_FREQUENCIES = ['Daily', 'Quarterly', 'Yearly'];

export const MOULD_PM_FILTER_FREQUENCIES = [
  'All Frequencies',
  ...MOULD_PM_FREQUENCIES,
];

export const MOULD_PM_TECHNICIANS_POOL_LABEL = 'All Technicians';

export const MOULD_PM_STATUSES = [
  'Scheduled',
  'Draft',
  'Submitted for Engineer Review',
  'Pending Admin Approval',
  'Rejected by Engineer',
  'Rejected by Admin',
  'Closed',
];

export const MOULD_PM_STATUS_TO_UI = {
  OPEN: 'Scheduled',
  SCHEDULED: 'Scheduled',
  DRAFT: 'Draft',
  IN_PROGRESS: 'Draft',
  PENDING_ENGINEER_REVIEW: 'Submitted for Engineer Review',
  SUBMITTED: 'Submitted for Engineer Review',
  PENDING_ADMIN_APPROVAL: 'Pending Admin Approval',
  REJECTED_BY_ENGINEER: 'Rejected by Engineer',
  REJECTED_BY_ADMIN: 'Rejected by Admin',
  REJECTED: 'Rejected by Admin',
  CLOSED: 'Closed',
  APPROVED: 'Closed',
};

export const MOULD_PM_STATUS_BADGE_STYLES = {
  Scheduled: 'bg-blue-50 border-blue-200 text-blue-700',
  Draft: 'bg-blue-50 border-blue-200 text-blue-700',
  'Submitted for Engineer Review':
    'bg-[#fff7ed] border-[#fed7aa] text-[#c2410c]',
  'Pending Admin Approval': 'bg-[#fef3c7] border-[#fde68a] text-[#b45309]',
  'Rejected by Engineer': 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]',
  'Rejected by Admin': 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]',
  Closed: 'bg-[#d1fae5] border-[#6ee7b7] text-[#065f46]',
};

export const MOULD_DAILY_CHECKSHEET_META = {
  title: 'DAILY CHECK POINTS OF MOULD DURING RUNNING',
  docNo: 'Doc. No.- STD/TR/F09',
  revNo: 'Rev. No.-01',
  revDate: 'Rev. Date-27.7.2021',
  revisionDetail: 'INSERT SCORING CHECK POINT ADDED',
  revisionDate: '27.7.2021',
  revisionNo: '01',
};

export const MOULD_DAILY_CHECKPOINTS = [
  { srNo: 1, checkPoint: 'PROPER CLEAN CORE AND CAVITY' },
  {
    srNo: 2,
    checkPoint:
      'APPLY OIL & GREASING ON GUIDE PILLER AND GUIDE BUSH & SLIDER PARTS',
  },
  { srNo: 3, checkPoint: 'CHECK ABNORMAL SOUND IN MOLD' },
  { srNo: 4, checkPoint: 'IDENTIFICATION OF CALANDER PROVISION' },
  { srNo: 5, checkPoint: 'CHECK & CONFIRM SLIDER MOVEMENT' },
  {
    srNo: 6,
    checkPoint:
      'CHECK & CONFIRM EJECTOR MOVEMENT AND SLIDER, LIFTER & PARTING LINE SCORING.',
  },
  { srNo: 7, checkPoint: 'CHECK & CONFIRM COOLING LEAKAGE' },
  { srNo: 8, checkPoint: 'CHECK & CONFIRM CLEAN AIR VENTS' },
  { srNo: 9, checkPoint: 'CHECK & CONFIRM FINGER CAM PIN DELAY PROVISION' },
  { srNo: 10, checkPoint: 'CHECK MACHINE NOZZLE LEAKAGE' },
  { srNo: 11, checkPoint: 'CHECK THE LOSSEN WIRE OF HRS/TC CONNECTOR' },
  {
    srNo: 12,
    checkPoint: 'CHECK EJECTOR LIMIT SWITCH WORKING ON THE MACHINE.',
  },
  {
    srNo: 13,
    checkPoint: 'CHECK FOR LOOSENESS OF LIFTER AND SPRUNG CORE.',
  },
  {
    srNo: 14,
    checkPoint: 'CHECK MOVEMENT & OIL LEAKAGE IN HYDRAULIC CYLINDER.',
  },
  { srNo: 15, checkPoint: 'CHECK THE MOULD SAFETY' },
  { srNo: 16, checkPoint: 'CHECK & CONFIRM INSERT SCORING' },
];

/**
 * Moulds PM checkpoint templates by frequency:
 *   - Daily: exact 16 STD/TR/F09 checkpoints
 *   - Quarterly / Yearly: intentionally empty until client sheets are provided
 */
export const MOULD_PM_CHECKPOINTS_BY_FREQUENCY = {
  Daily: MOULD_DAILY_CHECKPOINTS,
  Quarterly: [],
  Yearly: [],
};

export const formatLocalIsoDate = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const normalizeMouldPmStatus = (raw) => {
  if (!raw) return 'Scheduled';
  const str = String(raw).trim();
  const upper = str.toUpperCase().replace(/\s+/g, '_');
  return MOULD_PM_STATUS_TO_UI[upper] || str;
};

export const normalizeMouldPmFrequency = (raw) => {
  const str = String(raw || '')
    .trim()
    .toLowerCase();
  if (str === 'd' || str === 'daily') return 'Daily';
  if (str === 'q' || str === 'quarterly') return 'Quarterly';
  if (str === 'y' || str === 'yearly') return 'Yearly';
  return 'Quarterly';
};

export const isDateFutureLocal = (isoDate) => {
  if (!isoDate) return false;
  const clean = String(isoDate).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  return clean > formatLocalIsoDate(new Date());
};

export const parseLocalIsoDate = (isoDate) => {
  const clean = String(isoDate || '').trim().slice(0, 10);
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const day = Number(match[3]);
  if (!y || m < 1 || m > 12 || day < 1 || day > 31) return null;
  return new Date(y, m - 1, day);
};

export const addMonthsClampedLocal = (dateObj, monthsToAdd, anchorDay = null) => {
  const desiredDay = anchorDay ?? dateObj.getDate();
  const firstOfTarget = new Date(
    dateObj.getFullYear(),
    dateObj.getMonth() + monthsToAdd,
    1
  );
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

/**
 * Computes the next scheduled cycle date for Daily (+1 day),
 * Quarterly (+3 months, month-end clamped, e.g. Jan 31 -> Apr 30),
 * or Yearly (+1 year, month-end clamped, e.g. Feb 29 -> Feb 28) in local YYYY-MM-DD.
 */
export const getNextMouldPmCycleDate = (baseIsoDate, frequency) => {
  const base = parseLocalIsoDate(baseIsoDate) || new Date();
  const freq = normalizeMouldPmFrequency(frequency);
  if (freq === 'Daily') {
    return formatLocalIsoDate(
      new Date(base.getFullYear(), base.getMonth(), base.getDate() + 1)
    );
  }
  if (freq === 'Quarterly') {
    return formatLocalIsoDate(addMonthsClampedLocal(base, 3, base.getDate()));
  }
  // Yearly
  return formatLocalIsoDate(addMonthsClampedLocal(base, 12, base.getDate()));
};

/**
 * Projects future recurring occurrence dates of a Mould PM schedule that fall
 * inside (viewYear, viewMonth 0-indexed) strictly for Daily, Quarterly, Yearly.
 * Never returns dates earlier than the schedule's scheduledDate.
 */
export const projectMouldPmDatesInMonth = (schedule, viewYear, viewMonth) => {
  const start = parseLocalIsoDate(
    schedule?.scheduledDate || schedule?.scheduled_date || ''
  );
  if (!start) return [];

  const monthStart = new Date(viewYear, viewMonth, 1);
  const monthEnd = new Date(viewYear, viewMonth + 1, 0);
  if (start > monthEnd) return [];

  const freq = normalizeMouldPmFrequency(schedule?.frequency);
  const anchorDay = start.getDate();
  const results = [];

  let current = start;
  let step = 0;
  const maxSteps = 400;

  while (current <= monthEnd && step < maxSteps) {
    if (current >= start && current >= monthStart && current <= monthEnd) {
      results.push({
        isoDate: formatLocalIsoDate(current),
        day: current.getDate(),
        isProjected: step > 0,
      });
    }

    step += 1;
    if (freq === 'Daily') {
      current = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + step
      );
    } else if (freq === 'Quarterly') {
      current = addMonthsClampedLocal(start, step * 3, anchorDay);
    } else if (freq === 'Yearly') {
      current = addMonthsClampedLocal(start, step * 12, anchorDay);
    } else {
      break;
    }
  }

  return results;
};

export const formatMonthYearLabel = (isoDate) => {
  const clean = String(isoDate || formatLocalIsoDate()).slice(0, 10);
  const [y, m] = clean.split('-').map(Number);
  if (!y || !m) return clean;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleString(undefined, { month: 'long', year: 'numeric' });
};
