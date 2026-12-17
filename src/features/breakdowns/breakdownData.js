// Breakdown Management workflow constants and shared formatting helpers

export const BREAKDOWN_ROLES = [
  'Production Engineer',
  'Engineer',
  'Admin',
];

export const BREAKDOWN_STATUSES = [
  'All Status',
  'Pending Engineer Update',
  'Pending Prod Eng Sign-off',
  'Resolved',
  'Pending RCA',
  'Pending Admin Approval',
  'Closed',
];

export const BREAKDOWN_STATUS_VARIANTS = {
  'Pending Engineer Update': 'blue',
  'Pending Prod Eng Sign-off': 'orange',
  'Waiting for RCA & Admin Approval': 'orange',
  Resolved: 'green',
  'Pending RCA': 'red',
  'Pending Admin Approval': 'orange',
  Closed: 'green',
  // Legacy status fallbacks
  Reported: 'blue',
  Assigned: 'blue',
  'Under Inspection': 'orange',
  'Under Repair': 'orange',
  'RCA Required': 'red',
  'RCA Submitted': 'orange',
};

export const PRIORITY_VARIANTS = {
  Critical: 'red',
  High: 'orange',
  Medium: 'blue',
  Low: 'slate',
};

export const ENGINEER_OPTIONS = [];

export const CATEGORY_OPTIONS = ['Minor', 'Major'];

export const PRIORITY_OPTIONS = ['Critical', 'High', 'Medium', 'Low'];

// Calculate downtime strictly as: Completion Time - Breakdown Start Time
// When completionIso is empty and fallbackNowMs is provided, computes live elapsed minutes.
export const calculateDowntimeMinutes = (
  startIso,
  completionIso,
  fallbackNowMs = null
) => {
  if (!startIso) return null;
  const start = new Date(startIso).getTime();
  if (Number.isNaN(start)) return null;
  if (completionIso) {
    const end = new Date(completionIso).getTime();
    if (Number.isNaN(end) || end < start) return null;
    return Math.round((end - start) / 60000);
  }
  if (fallbackNowMs !== null && fallbackNowMs !== undefined) {
    return Math.max(0, Math.round((fallbackNowMs - start) / 60000));
  }
  return null;
};

export const getEffectiveBreakdownCategory = (item, downtimeMins) => {
  if (item?.requiresRca || item?.requires_rca) {
    return 'Major';
  }
  if (downtimeMins !== null && downtimeMins !== undefined) {
    return downtimeMins > 30 ? 'Major' : 'Minor';
  }
  return item?.category === 'Major' ? 'Major' : 'Minor';
};

// Display downtime in both minutes and hours
export const formatDowntime = (minutes) => {
  if (minutes === null || minutes === undefined) return 'Repair In Progress';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${minutes} mins (${hrs}h ${mins}m)`;
};

export const formatDateTimeDisplay = (isoStr) => {
  if (!isoStr) return '—';
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return isoStr;
  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};
