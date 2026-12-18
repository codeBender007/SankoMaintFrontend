// Deterministic frontend-only mock/placeholder telemetry & history for Machine Details page.
// Zero localStorage/sessionStorage usage. Structured so real backend APIs can replace this later.

const hashString = (input) => {
  const str = String(input || 'machine');
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
};

const TECHNICIANS = [
  'Karan Mehta',
  'Deepak Patel',
  'Suresh Nair',
  'Vikram Singh',
  'Amit Verma',
  'Prakash Kumar',
];

const MOLDS = [
  'MLD-SG-204 (4-Cavity)',
  'MLD-SG-118 (2-Cavity)',
  'MLD-SG-309 (8-Cavity)',
  'MLD-SG-142 (1-Cavity)',
  'MLD-SG-275 (4-Cavity)',
];

const LINES = [
  'Line A - Exterior Trim',
  'Line B - Interior Trim',
  'Line C - Functional Parts',
  'Line D - Precision Moulding',
];

const MONTHS_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const pick = (arr, seed, offset = 0) => arr[(seed + offset) % arr.length];

const formatShortDate = (daysAgo) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const dd = String(d.getDate()).padStart(2, '0');
  const mmm = MONTHS_SHORT[d.getMonth()];
  const yyyy = d.getFullYear();
  return `${dd} ${mmm} ${yyyy}`;
};

const formatShortDateTime = (daysAgo, timeLabel) =>
  `${formatShortDate(daysAgo)}, ${timeLabel}`;

export const getMachineTelemetry = (machine) => {
  const key = `${machine?.isSubMachine ? 'sub' : 'main'}-${machine?.id || ''}-${machine?.name || ''}`;
  const seed = hashString(key);

  const runningHoursNum = 720 + (seed % 640);
  const pmThreshold = 150000;
  const strokeCount = 58000 + ((seed * 137) % 82000);
  const availabilityNum = (78 + (seed % 20) + ((seed % 9) * 0.1)).toFixed(1);
  const oeeNum = Math.max(68, Number(availabilityNum) - 2.7).toFixed(1);
  const cycleTimeNum = (24 + (seed % 14) + ((seed % 5) * 0.2)).toFixed(1);
  const oilTempNum = (39.5 + (seed % 9) + ((seed % 7) * 0.1)).toFixed(1);
  const barrelTempNum = 210 + (seed % 25);
  const clampingBar = 130 + (seed % 25);
  const motorKw = 30 + (seed % 35);

  return {
    line: machine?.line || pick(LINES, seed, 1),
    runningHours:
      machine?.runningHours && machine.runningHours !== '0 hrs'
        ? machine.runningHours
        : `${runningHoursNum.toLocaleString('en-IN')} hrs`,
    strokeCount,
    strokeCountFormatted: `${strokeCount.toLocaleString('en-IN')} shots`,
    pmThreshold,
    pmThresholdFormatted: pmThreshold.toLocaleString('en-IN'),
    pmProgressPercent: Math.min(100, Math.round((strokeCount / pmThreshold) * 100)),
    availability: `${availabilityNum}%`,
    oee: `${oeeNum}%`,
    cycleTime: `${cycleTimeNum} sec`,
    oilTemp: `${oilTempNum} °C`,
    motorRating: machine?.maxLoad || `${motorKw} kW Servo-Hydraulic`,
    barrelTempStatus: `Normal (${barrelTempNum}°C)`,
    clampingPressure: `${clampingBar} Bar • Stable`,
    activeMoldId: pick(MOLDS, seed, 2),
  };
};

export const getMachineMockHistory = (machine) => {
  if (!machine) {
    return {
      maintenanceHistory: [],
      breakdownHistory: [],
    };
  }

  const key = `${machine.isSubMachine ? 'sub' : 'main'}-${machine.id || ''}-${machine.name || ''}`;
  const seed = hashString(key);
  const codeNum = (seed % 800) + 100;

  const maintenanceHistory = [
    {
      id: `PM-2026-${codeNum}`,
      date: formatShortDate(6 + (seed % 5)),
      type: 'Monthly PM',
      description:
        'Replaced hydraulic return line filter element & calibrated clamping pressure.',
      technician: pick(TECHNICIANS, seed, 0),
      status: 'Completed',
    },
    {
      id: `PM-2026-${codeNum + 1}`,
      date: formatShortDate(14 + (seed % 5)),
      type: 'Weekly PM',
      description:
        'Inspected toggle pins, automatic grease lubrication check & safety door interlocks.',
      technician: pick(TECHNICIANS, seed, 1),
      status: 'Completed',
    },
    {
      id: `PM-2026-${codeNum + 2}`,
      date: formatShortDate(36 + (seed % 7)),
      type: 'Monthly PM',
      description:
        'Cleaned oil cooler fins, checked heater band terminals & verified servo drive cabinet cooling.',
      technician: pick(TECHNICIANS, seed, 2),
      status: 'Completed',
    },
    {
      id: `PM-2026-${codeNum + 3}`,
      date: formatShortDate(65 + (seed % 9)),
      type: 'Quarterly PM',
      description:
        'Full tie-bar parallelism check, nozzle alignment verification & PLC backup.',
      technician: pick(TECHNICIANS, seed, 3),
      status: 'Completed',
    },
  ];

  const breakdownHistory = [
    {
      id: `BD-2026-${String((codeNum % 90) + 10).padStart(3, '0')}`,
      title: 'Hydraulic Pressure Drop',
      date: formatShortDateTime(4 + (seed % 4), '10:15 AM'),
      technician: pick(TECHNICIANS, seed, 2),
      status: 'Under Repair',
      downtime: '2h 20m',
    },
    {
      id: `BD-2026-${String(((codeNum + 17) % 90) + 10).padStart(3, '0')}`,
      title: 'Heater Zone-2 Sensor Alarm',
      date: formatShortDateTime(16 + (seed % 5), '02:15 PM'),
      technician: pick(TECHNICIANS, seed, 3),
      status: 'Resolved',
      downtime: '1h 10m',
    },
    {
      id: `BD-2026-${String(((codeNum + 31) % 90) + 10).padStart(3, '0')}`,
      title: 'Ejector Limit Switch Fault',
      date: formatShortDateTime(28 + (seed % 6), '11:05 AM'),
      technician: pick(TECHNICIANS, seed, 4),
      status: 'Resolved',
      downtime: '45m',
    },
  ];

  return {
    maintenanceHistory,
    breakdownHistory,
  };
};
