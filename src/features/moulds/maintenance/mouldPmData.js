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
  Scheduled: 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]',
  Draft: 'bg-[#f8fafc] border-[#cbd5e1] text-[#475569]',
  'Submitted for Engineer Review':
    'bg-[#fff7ed] border-[#fed7aa] text-[#c2410c]',
  'Pending Admin Approval': 'bg-[#fef3c7] border-[#fde68a] text-[#b45309]',
  'Rejected by Engineer': 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]',
  'Rejected by Admin': 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]',
  Closed: 'bg-[#d1fae5] border-[#6ee7b7] text-[#065f46]',
};

/**
 * Intentionally empty checkpoint templates (Phase 1).
 * Real Moulds PM checkpoints will be populated when client templates are finalized.
 */
export const MOULD_PM_CHECKPOINTS_BY_FREQUENCY = {
  Daily: [],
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

/**
 * Computes the next scheduled cycle date for Daily (+1 day),
 * Quarterly (+3 months), or Yearly (+1 year) in local YYYY-MM-DD.
 */
export const getNextMouldPmCycleDate = (baseIsoDate, frequency) => {
  const clean = String(baseIsoDate || '').trim().slice(0, 10);
  const parts = clean.split('-').map(Number);
  const d =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  const freq = normalizeMouldPmFrequency(frequency);
  if (freq === 'Daily') {
    d.setDate(d.getDate() + 1);
  } else if (freq === 'Quarterly') {
    d.setMonth(d.getMonth() + 3);
  } else if (freq === 'Yearly') {
    d.setFullYear(d.getFullYear() + 1);
  }
  return formatLocalIsoDate(d);
};

export const formatMonthYearLabel = (isoDate) => {
  const clean = String(isoDate || formatLocalIsoDate()).slice(0, 10);
  const [y, m] = clean.split('-').map(Number);
  if (!y || !m) return clean;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleString(undefined, { month: 'long', year: 'numeric' });
};
