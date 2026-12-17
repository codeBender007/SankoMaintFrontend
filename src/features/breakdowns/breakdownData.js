// Breakdown Management data and helpers for Maintenance 4.0 workflow
// Pure React state only (no localStorage or backend APIs)

export const BREAKDOWN_ROLES = [
  'Technician',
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

export const MACHINE_CATALOG = [
  { id: 'IMM-01', name: 'Toshiba 180T Injection', line: 'Plant 1 • Line A - Automotive' },
  { id: 'IMM-02', name: 'Sumitomo 220T High-Speed', line: 'Plant 1 • Line A - Automotive' },
  { id: 'IMM-03', name: 'Fanuc Roboshot 150T', line: 'Plant 1 • Line A - Automotive' },
  { id: 'IMM-04', name: 'Toshiba 250T Servo', line: 'Plant 1 • Line B - Interior Trim' },
  { id: 'IMM-05', name: 'Nissei 350T Precision', line: 'Plant 1 • Line B - Interior Trim' },
  { id: 'IMM-06', name: 'JSW 450T Heavy Mold', line: 'Plant 1 • Line C - Bumper Line' },
  { id: 'IMM-07', name: 'Engel 300T Duo', line: 'Plant 1 • Line C - Bumper Line' },
  { id: 'IMM-08', name: 'Sumitomo 180T Electric', line: 'Plant 1 • Line D - Precision Gear' },
  { id: 'IMM-09', name: 'Fanuc Roboshot 100T', line: 'Plant 1 • Line D - Precision Gear' },
  { id: 'IMM-10', name: 'Toshiba 350T Hydraulic', line: 'Plant 1 • Line D - Precision Gear' },
];

export const ENGINEER_OPTIONS = [
];

export const CATEGORY_OPTIONS = ['Minor', 'Major'];

export const PRIORITY_OPTIONS = ['Critical', 'High', 'Medium', 'Low'];

// Calculate downtime strictly as: Actual Repair Completion Time - Breakdown Start Time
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

const minutesAgoLocalIso = (minsAgo) => {
  const d = new Date(Date.now() - minsAgo * 60000);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
};

export const initialBreakdownRecords = [
  {
    id: 'BD-2026-039',
    breakdownId: 'BD-2026-039',
    machineId: 'IMM-02',
    machineName: 'Sumitomo 220T High-Speed',
    machineNameNo: 'IMM-02 — Sumitomo 220T High-Speed',
    plantLine: 'Plant 1 • Line A - Automotive',
    date: '2026-12-17',
    time: '09:00',
    startTime: '2026-12-17T09:00',
    breakdownDate: '2026-12-17',
    breakdownStartTime: '2026-12-17T09:00',
    actualRepairCompletionTime: '2026-12-17T09:15',
    problemDescription:
      'Ejector blow valve air regulator pressure fluctuation causing intermittent part drop.',
    complainBy: 'Priya Deshmukh',
    attendedBy: 'Rohan Sharma',
    correctiveAction:
      'Replaced FRL diaphragm seal and verified steady 6 Bar air supply.',
    handoverDateTime: '2026-12-17 09:15',
    productionInchargeSig: 'Priya Deshmukh',
    maintenanceInchargeSig: 'Rohan Sharma',
    category: 'Minor',
    status: 'Resolved',
    assignedEngineer: 'Rohan Sharma',
    rca: null,
    adminRemarks: '',
    closedBy: '',
    closedAt: '',
  },
  {
    id: 'BD-2026-042',
    breakdownId: 'BD-2026-042',
    machineId: 'IMM-01',
    machineName: 'Toshiba 180T Injection',
    machineNameNo: 'IMM-01 — Toshiba 180T Injection',
    plantLine: 'Plant 1 • Line A - Automotive',
    date: '2026-12-17',
    time: '10:10',
    startTime: '2026-12-17T10:10',
    breakdownDate: '2026-12-17',
    breakdownStartTime: '2026-12-17T10:10',
    actualRepairCompletionTime: '2026-12-17T10:35',
    problemDescription:
      'Hopper loader vacuum sensor false-tripping during resin feed cycle.',
    complainBy: 'Priya Deshmukh',
    attendedBy: 'Karan Mehta',
    correctiveAction:
      'Cleaned capacitive level sensor lens, re-calibrated sensitivity, and tested 5 feed cycles.',
    handoverDateTime: '2026-12-17 10:35',
    productionInchargeSig: 'Priya Deshmukh',
    maintenanceInchargeSig: 'Karan Mehta',
    category: 'Minor',
    status: 'Resolved',
    assignedEngineer: 'Karan Mehta',
    rca: null,
    adminRemarks: '',
    closedBy: '',
    closedAt: '',
  },
  {
    id: 'BD-2026-043',
    breakdownId: 'BD-2026-043',
    machineId: 'IMM-03',
    machineName: 'Fanuc Roboshot 150T',
    machineNameNo: 'IMM-03 — Fanuc Roboshot 150T',
    plantLine: 'Plant 1 • Line A - Automotive',
    date: minutesAgoLocalIso(45).slice(0, 10),
    time: minutesAgoLocalIso(45).slice(11, 16),
    startTime: minutesAgoLocalIso(45),
    breakdownDate: minutesAgoLocalIso(45).slice(0, 10),
    breakdownStartTime: minutesAgoLocalIso(45),
    actualRepairCompletionTime: '',
    problemDescription:
      'Safety gate interlock cam misaligned causing intermittent mold-close cycle abort.',
    complainBy: 'Priya Deshmukh',
    attendedBy: '',
    correctiveAction: '',
    handoverDateTime: '',
    productionInchargeSig: '',
    maintenanceInchargeSig: '',
    category: 'Major',
    status: 'Pending Engineer Update',
    assignedEngineer: 'Rohan Sharma',
    rca: null,
    adminRemarks: '',
    closedBy: '',
    closedAt: '',
  },
  {
    id: 'BD-2026-040',
    breakdownId: 'BD-2026-040',
    machineId: 'IMM-08',
    machineName: 'Sumitomo 180T Electric',
    machineNameNo: 'IMM-08 — Sumitomo 180T Electric',
    plantLine: 'Plant 1 • Line D - Precision Gear',
    date: minutesAgoLocalIso(65).slice(0, 10),
    time: minutesAgoLocalIso(65).slice(11, 16),
    startTime: minutesAgoLocalIso(65),
    breakdownDate: minutesAgoLocalIso(65).slice(0, 10),
    breakdownStartTime: minutesAgoLocalIso(65),
    actualRepairCompletionTime: minutesAgoLocalIso(0),
    problemDescription:
      'Barrel Heater Zone-2 K-type thermocouple open circuit alarm halting injection cycle.',
    complainBy: 'Priya Deshmukh',
    attendedBy: 'Karan Mehta',
    correctiveAction:
      'Installed new K-type thermocouple (SP-302) and tightened ceramic terminal block.',
    handoverDateTime: minutesAgoLocalIso(0).replace('T', ' '),
    productionInchargeSig: 'Priya Deshmukh',
    maintenanceInchargeSig: 'Karan Mehta',
    category: 'Major',
    status: 'Pending RCA',
    assignedEngineer: 'Karan Mehta',
    rca: null,
    adminRemarks: '',
    closedBy: '',
    closedAt: '',
  },
  {
    id: 'BD-2026-041',
    breakdownId: 'BD-2026-041',
    machineId: 'IMM-04',
    machineName: 'Toshiba 250T Servo',
    machineNameNo: 'IMM-04 — Toshiba 250T Servo',
    plantLine: 'Plant 1 • Line B - Interior Trim',
    date: minutesAgoLocalIso(90).slice(0, 10),
    time: minutesAgoLocalIso(90).slice(11, 16),
    startTime: minutesAgoLocalIso(90),
    breakdownDate: minutesAgoLocalIso(90).slice(0, 10),
    breakdownStartTime: minutesAgoLocalIso(90),
    actualRepairCompletionTime: minutesAgoLocalIso(0),
    problemDescription:
      'Main proportional pressure valve solenoid coil overheated causing sudden clamping pressure drop.',
    complainBy: 'Priya Deshmukh',
    attendedBy: 'Karan Mehta',
    correctiveAction:
      'Replaced failed 24V solenoid coil (SP-512) and air-cleaned oil cooler fins.',
    handoverDateTime: minutesAgoLocalIso(0).replace('T', ' '),
    productionInchargeSig: 'Priya Deshmukh',
    maintenanceInchargeSig: 'Karan Mehta',
    category: 'Major',
    status: 'Pending Admin Approval',
    assignedEngineer: 'Karan Mehta',
    rca: {
      rootCause:
        'Proportional pressure valve 24V solenoid coil insulation degradation.',
      whyHappened:
        'Extended high-duty clamping cycles combined with clogged oil cooler fins caused elevated hydraulic manifold heat.',
      correctiveAction:
        'Installed new 24V solenoid coil and flushed hydraulic return line filter.',
      preventiveAction:
        'Add bi-weekly infrared thermal check of solenoid coils and cooler fin cleaning to PM checklist.',
      responsiblePerson: 'Karan Mehta',
      rcaDate: minutesAgoLocalIso(0).slice(0, 10),
      engineerRemarks:
        'Submitted to Plant Admin for final verification and closure.',
    },
    adminRemarks: '',
    closedBy: '',
    closedAt: '',
  },
];
