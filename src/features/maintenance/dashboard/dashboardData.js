// Sample analytics datasets for Dashboard charts (ready for future backend API integration)

export const machineProductionChartData = [
  { name: 'IMM-01', Target: 2400, Actual: 2310 },
  { name: 'IMM-02', Target: 2800, Actual: 2690 },
  { name: 'IMM-03', Target: 3200, Actual: 3120 },
  { name: 'IMM-04', Target: 2000, Actual: 1490 },
  { name: 'IMM-05', Target: 1800, Actual: 1715 },
  { name: 'IMM-06', Target: 1200, Actual: 1145 },
  { name: 'IMM-07', Target: 1600, Actual: 1505 },
  { name: 'IMM-08', Target: 2600, Actual: 2180 },
  { name: 'IMM-09', Target: 3000, Actual: 2910 },
  { name: 'IMM-10', Target: 2200, Actual: 2105 },
];

export const shiftComparisonData = [
  { shift: 'Shift A', Actual: 7635, Rejected: 108 },
  { shift: 'Shift B', Actual: 7015, Rejected: 87 },
  { shift: 'Shift C', Actual: 6520, Rejected: 54 },
];

export const SAMPLE_PRODUCTION_TREND = {
  '7d': [
    { date: '14 Nov', ActualGood: 19450, Rejected: 210 },
    { date: '15 Nov', ActualGood: 20120, Rejected: 185 },
    { date: '16 Nov', ActualGood: 18940, Rejected: 260 },
    { date: '17 Nov', ActualGood: 21300, Rejected: 175 },
    { date: '18 Nov', ActualGood: 20880, Rejected: 192 },
    { date: '19 Nov', ActualGood: 21640, Rejected: 164 },
    { date: '20 Nov', ActualGood: 21170, Rejected: 249 },
  ],
  '30d': [
    { date: '25 Oct', ActualGood: 18600, Rejected: 230 },
    { date: '29 Oct', ActualGood: 19250, Rejected: 215 },
    { date: '02 Nov', ActualGood: 20400, Rejected: 190 },
    { date: '06 Nov', ActualGood: 19850, Rejected: 240 },
    { date: '10 Nov', ActualGood: 21100, Rejected: 178 },
    { date: '14 Nov', ActualGood: 19450, Rejected: 210 },
    { date: '17 Nov', ActualGood: 21300, Rejected: 175 },
    { date: '20 Nov', ActualGood: 21170, Rejected: 249 },
  ],
  month: [
    { date: '01 Nov', ActualGood: 19800, Rejected: 195 },
    { date: '04 Nov', ActualGood: 20540, Rejected: 182 },
    { date: '07 Nov', ActualGood: 19120, Rejected: 245 },
    { date: '10 Nov', ActualGood: 21100, Rejected: 178 },
    { date: '13 Nov', ActualGood: 20750, Rejected: 190 },
    { date: '16 Nov', ActualGood: 18940, Rejected: 260 },
    { date: '20 Nov', ActualGood: 21170, Rejected: 249 },
  ],
};

export const SAMPLE_MACHINE_STATUS = [
  { status: 'Running' },
  { status: 'Running' },
  { status: 'Running' },
  { status: 'Running' },
  { status: 'Running' },
  { status: 'Idle' },
  { status: 'Under Maintenance' },
  { status: 'Under Maintenance' },
  { status: 'Breakdown' },
  { status: 'Breakdown' },
];

export const SAMPLE_PM_MONTHLY_TREND = [
  { month: 'Jun', Scheduled: 24, Completed: 22, Pending: 2 },
  { month: 'Jul', Scheduled: 26, Completed: 25, Pending: 1 },
  { month: 'Aug', Scheduled: 28, Completed: 24, Pending: 4 },
  { month: 'Sep', Scheduled: 25, Completed: 23, Pending: 2 },
  { month: 'Oct', Scheduled: 30, Completed: 28, Pending: 2 },
  { month: 'Nov', Scheduled: 27, Completed: 21, Pending: 6 },
];

export const SAMPLE_LOW_STOCK_PARTS = [
  {
    partCode: 'SP-512',
    description: 'Proportional Pressure Relief Solenoid Coil 24V',
    availableStock: 0,
    minThreshold: 2,
  },
  {
    partCode: 'SP-215',
    description: 'Synthetic High-Temp Toggle Grease Cartridge',
    availableStock: 4,
    minThreshold: 5,
  },
  {
    partCode: 'SP-108',
    description: 'Ceramic Barrel Heater Band 240V',
    availableStock: 3,
    minThreshold: 4,
  },
  {
    partCode: 'SP-302',
    description: 'K-Type Barrel Thermocouple Sensor Probe',
    availableStock: 2,
    minThreshold: 4,
  },
];

export const CHART_COLORS = {
  primary: '#0915ad',
  primarySoft: '#3b82f6',
  baseline: '#e2e8f0',
  slateMuted: '#94a3b8',
  emerald: '#059669',
  amber: '#d97706',
  rose: '#cbd5e1',
};

export const AXIS_TICK_STYLE = {
  fill: '#64748b',
  fontSize: 11,
  fontWeight: 500,
};

// Temporary 12-month sample datasets for Dashboard MTTR & MTBF preview
// Replace with live backend API data once breakdown & machine operating-hour APIs are connected
export const TEMP_SAMPLE_MTTR_DATA = [
  { month: 'January', mttr: 4.5 },
  { month: 'February', mttr: 3.8 },
  { month: 'March', mttr: 4.2 },
  { month: 'April', mttr: 3.5 },
  { month: 'May', mttr: 3.2 },
  { month: 'June', mttr: 2.9 },
  { month: 'July', mttr: 3.4 },
  { month: 'August', mttr: 2.8 },
  { month: 'September', mttr: 3.1 },
  { month: 'October', mttr: 2.7 },
  { month: 'November', mttr: 3.0 },
  { month: 'December', mttr: 2.5 },
];

export const TEMP_SAMPLE_MTBF_DATA = [
  { month: 'January', mtbf: 150 },
  { month: 'February', mtbf: 165 },
  { month: 'March', mtbf: 158 },
  { month: 'April', mtbf: 180 },
  { month: 'May', mtbf: 195 },
  { month: 'June', mtbf: 210 },
  { month: 'July', mtbf: 205 },
  { month: 'August', mtbf: 225 },
  { month: 'September', mtbf: 215 },
  { month: 'October', mtbf: 240 },
  { month: 'November', mtbf: 250 },
  { month: 'December', mtbf: 270 },
];

export const calculateSampleAverage = (items = [], valueKey) => {
  if (!Array.isArray(items) || items.length === 0) return null;
  const sum = items.reduce((acc, item) => acc + Number(item[valueKey] || 0), 0);
  return Number((sum / items.length).toFixed(2));
};

// Temporary top-5 machine breakdown sample dataset (replace with backend API data later)
export const TEMP_SAMPLE_MACHINE_BREAKDOWNS = [
  { machineName: 'CNC Machine 01', breakdowns: 12 },
  { machineName: 'Hydraulic Press 02', breakdowns: 9 },
  { machineName: 'Injection Moulding 03', breakdowns: 7 },
  { machineName: 'Conveyor Belt 04', breakdowns: 5 },
  { machineName: 'Cutting Machine 05', breakdowns: 3 },
];

export const getTopBreakdownMachines = (items = [], limit = 5) => {
  if (!Array.isArray(items) || items.length === 0) return [];
  return [...items]
    .sort((a, b) => Number(b.breakdowns || 0) - Number(a.breakdowns || 0))
    .slice(0, limit);
};

// Temporary Preventive Maintenance Performance sample dataset (replace with backend API data later)
export const TEMP_SAMPLE_PM_PERFORMANCE = [
  { status: 'Completed', tasks: 68, color: '#059669' },
  { status: 'Pending', tasks: 20, color: '#d97706' },
  { status: 'Overdue', tasks: 12, color: '#e11d48' },
];

export const buildPmPerformanceSummary = (items = []) => {
  if (!Array.isArray(items) || items.length === 0) {
    return { totalTasks: 0, chartData: [] };
  }

  const totalTasks = items.reduce(
    (sum, item) => sum + Number(item?.tasks || 0),
    0
  );

  const chartData = items.map((item) => {
    const count = Number(item?.tasks || 0);
    const percentage =
      totalTasks > 0 ? Number(((count / totalTasks) * 100).toFixed(1)) : 0;

    return {
      status: item.status,
      tasks: count,
      percentage,
      color: item.color,
    };
  });

  return { totalTasks, chartData };
};

// Temporary 12-month Production Performance (Target vs Actual) sample dataset (replace with backend API data later)
export const TEMP_SAMPLE_MONTHLY_PRODUCTION_PERFORMANCE = [
  { month: 'January', targetProduction: 10000, actualProduction: 9200 },
  { month: 'February', targetProduction: 11000, actualProduction: 10500 },
  { month: 'March', targetProduction: 12000, actualProduction: 11500 },
  { month: 'April', targetProduction: 11500, actualProduction: 10800 },
  { month: 'May', targetProduction: 12500, actualProduction: 12000 },
  { month: 'June', targetProduction: 13000, actualProduction: 12600 },
  { month: 'July', targetProduction: 14000, actualProduction: 13200 },
  { month: 'August', targetProduction: 13500, actualProduction: 12800 },
  { month: 'September', targetProduction: 14500, actualProduction: 14000 },
  { month: 'October', targetProduction: 15000, actualProduction: 14200 },
  { month: 'November', targetProduction: 15500, actualProduction: 15000 },
  { month: 'December', targetProduction: 16000, actualProduction: 15400 },
];

// Aggregate Production Performance (Target vs Actual) by machine
export const buildMachineProductionPerformance = (records = []) => {
  if (!Array.isArray(records) || records.length === 0) return [];

  const byMachine = new Map();

  records.forEach((record) => {
    const machineId = String(record?.machineId || '').trim();
    const machineName = String(record?.machineName || '').trim();
    const key = machineId || machineName;
    if (!key) return;

    const existing = byMachine.get(key) || {
      machineId: key,
      machineLabel: machineId || machineName,
      fullMachineName: machineId && machineName ? `${machineId} — ${machineName}` : key,
      targetProduction: 0,
      actualProduction: 0,
    };

    existing.targetProduction += Number(record?.targetOutput ?? record?.targetProducts ?? 0);
    existing.actualProduction += Number(record?.actualGoodParts ?? record?.actualProduced ?? 0);
    byMachine.set(key, existing);
  });

  return Array.from(byMachine.values());
};

// Temporary Inventory Stock Analysis sample dataset (replace with backend API data later)
export const TEMP_SAMPLE_INVENTORY_STOCK_ANALYSIS = [
  { status: 'Available Stock', items: 75, color: '#059669' },
  { status: 'Low Stock', items: 18, color: '#d97706' },
  { status: 'Out of Stock', items: 7, color: '#e11d48' },
];

export const buildInventoryStockSummary = (records = []) => {
  if (!Array.isArray(records) || records.length === 0) {
    return { totalItems: 0, chartData: [] };
  }

  const totalItems = records.reduce(
    (sum, item) => sum + Number(item?.items || 0),
    0
  );

  const chartData = records.map((item) => {
    const count = Number(item?.items || 0);
    const percentage =
      totalItems > 0 ? Number(((count / totalItems) * 100).toFixed(1)) : 0;

    return {
      status: item.status,
      items: count,
      percentage,
      color: item.color,
    };
  });

  return { totalItems, chartData };
};

const formatMonthLabel = (dateObj) =>
  dateObj.toLocaleString('en-GB', { month: 'short', year: 'numeric' });

const toMonthKey = (dateObj) => {
  const yyyy = dateObj.getFullYear();
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}`;
};

// MTTR = Total repair duration (hours) / Number of completed breakdown repairs
// Uses ONLY valid repairStartTime and actualRepairCompletionTime (never creation or RCA dates)
export const calculateMttrMetrics = (breakdowns = []) => {
  if (!Array.isArray(breakdowns) || breakdowns.length === 0) {
    return { averageHours: null, completedCount: 0, monthlyData: [] };
  }

  let totalRepairHours = 0;
  let completedCount = 0;
  const monthlyBuckets = new Map();

  breakdowns.forEach((record) => {
    const startRaw = record?.repairStartTime;
    const endRaw = record?.actualRepairCompletionTime;

    if (!startRaw || !endRaw) return;

    const startDate = new Date(startRaw);
    const endDate = new Date(endRaw);
    const startMs = startDate.getTime();
    const endMs = endDate.getTime();

    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
      return;
    }

    const durationHours = (endMs - startMs) / 3600000;
    totalRepairHours += durationHours;
    completedCount += 1;

    const monthKey = toMonthKey(endDate);
    const existing = monthlyBuckets.get(monthKey) || {
      monthKey,
      month: formatMonthLabel(endDate),
      totalHours: 0,
      count: 0,
    };

    existing.totalHours += durationHours;
    existing.count += 1;
    monthlyBuckets.set(monthKey, existing);
  });

  if (completedCount === 0) {
    return { averageHours: null, completedCount: 0, monthlyData: [] };
  }

  const monthlyData = Array.from(monthlyBuckets.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .map((bucket) => ({
      month: bucket.month,
      mttr: Number((bucket.totalHours / bucket.count).toFixed(2)),
      repairs: bucket.count,
    }));

  return {
    averageHours: Number((totalRepairHours / completedCount).toFixed(2)),
    completedCount,
    monthlyData,
  };
};

// MTBF = Total machine operating hours / Number of machine failures
// Requires actual monthly operating-hour logs (never uses calendar hours or undated totals)
export const calculateMtbfMetrics = (
  breakdowns = [],
  monthlyOperatingLogs = []
) => {
  if (
    !Array.isArray(monthlyOperatingLogs) ||
    monthlyOperatingLogs.length === 0
  ) {
    return { averageHours: null, failureCount: 0, monthlyData: [] };
  }

  // Group valid operating hours by YYYY-MM
  const operatingByMonth = new Map();
  monthlyOperatingLogs.forEach((entry) => {
    const monthKey = entry?.monthKey;
    const hours = Number(entry?.operatingHours);
    if (!monthKey || !Number.isFinite(hours) || hours < 0) return;

    const parsedMonth = new Date(`${monthKey}-01T00:00:00`);
    if (Number.isNaN(parsedMonth.getTime())) return;

    const existing = operatingByMonth.get(monthKey) || {
      monthKey,
      month: entry.month || formatMonthLabel(parsedMonth),
      operatingHours: 0,
    };
    existing.operatingHours += hours;
    operatingByMonth.set(monthKey, existing);
  });

  if (operatingByMonth.size === 0) {
    return { averageHours: null, failureCount: 0, monthlyData: [] };
  }

  // Count machine failures in months that have recorded operating hours
  const failuresByMonth = new Map();
  if (Array.isArray(breakdowns)) {
    breakdowns.forEach((record) => {
      if (!record?.breakdownStartTime) return;
      const startDate = new Date(record.breakdownStartTime);
      if (Number.isNaN(startDate.getTime())) return;

      const monthKey = toMonthKey(startDate);
      if (!operatingByMonth.has(monthKey)) return;

      failuresByMonth.set(monthKey, (failuresByMonth.get(monthKey) || 0) + 1);
    });
  }

  let totalOperatingHours = 0;
  let totalFailures = 0;
  const monthlyData = [];

  Array.from(operatingByMonth.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .forEach((item) => {
      const failures = failuresByMonth.get(item.monthKey) || 0;
      totalOperatingHours += item.operatingHours;
      totalFailures += failures;

      if (failures > 0) {
        monthlyData.push({
          month: item.month,
          mtbf: Number((item.operatingHours / failures).toFixed(2)),
          operatingHours: Number(item.operatingHours.toFixed(1)),
          failures,
        });
      }
    });

  if (totalFailures === 0 || monthlyData.length === 0) {
    return { averageHours: null, failureCount: 0, monthlyData: [] };
  }

  return {
    averageHours: Number((totalOperatingHours / totalFailures).toFixed(2)),
    failureCount: totalFailures,
    monthlyData,
  };
};
