import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LabelList,
  ReferenceLine,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Wrench,
  Clock,
  TriangleAlert,
  Factory,
  Cpu,
  CalendarCheck,
  Package,
  ClipboardCheck,
  Layers,
  BarChart3,
} from 'lucide-react';
import { useMachines } from '../../../context/MachineContext';
import { useMaintenance } from '../../../context/MaintenanceContext';
import { useInventory } from '../../../context/InventoryContext';
import { productionService } from '../production/productionService';
import {
  SAMPLE_MACHINE_STATUS,
  SAMPLE_PM_MONTHLY_TREND,
  SAMPLE_LOW_STOCK_PARTS,
  TEMP_SAMPLE_MTTR_DATA,
  TEMP_SAMPLE_MTBF_DATA,
  TEMP_SAMPLE_MACHINE_BREAKDOWNS,
  buildMachineProductionPerformance,
  getTopBreakdownMachines,
} from './dashboardData';

// Brand Blue & Blue-Grey Palette (Light Mode Only)
const PALETTE = {
  blue: '#0c1bd6',
  midBlue: '#6b8ddb',
  lightBlue: '#9db4e6',
  navy: '#14306b',
  deepNavy: '#0f2557',
  blueGrey: '#a3b1cc',
  lightBlueGrey: '#d9e0ee',
  ringTrack: '#e8ecf3',
};

const DASHBOARD_AXIS_TICK = {
  fill: '#64748b',
  fontSize: 10.5,
  fontWeight: 500,
};

const CARD_CLASS =
  'bg-white border border-[#e8ecf3] rounded-[14px] px-[18px] py-[16px] shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-col justify-between';

// Reusable Chart Card Header
const ChartCardHeader = ({ icon, title, subtitle, rightContent }) => {
  const IconComp = icon;
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[#e8ecf3] pb-[8px] mb-[14px]">
      <div className="flex items-center gap-[11px] min-w-0">
        <div className="w-[32px] h-[32px] rounded-[9px] bg-[#eef2f9] text-[#0c1bd6] flex items-center justify-center shrink-0">
          <IconComp size={17} strokeWidth={1.85} />
        </div>
        <div className="min-w-0">
          <h3 className="text-[14px] font-bold text-[#0f172a] leading-[1.25] tracking-[-0.01em] truncate">
            {title}
          </h3>
          <p className="text-[11.5px] font-normal text-[#64748b] leading-[1.35] mt-0.5 truncate">
            {subtitle}
          </p>
        </div>
      </div>
      {rightContent && (
        <div className="shrink-0 flex items-center gap-2">{rightContent}</div>
      )}
    </div>
  );
};

// Reusable Header Status Tag ("Lower is better" / "Higher is better")
const HeaderTag = ({ children }) => (
  <span className="inline-flex items-center text-[11px] font-semibold bg-[#eef2f9] text-[#14306b] rounded-[6px] px-[9px] py-[3px] whitespace-nowrap">
    {children}
  </span>
);

// Compact Header Legend with Small Rounded Square Markers
const HeaderLegend = ({ items }) => (
  <div className="flex items-center gap-3 text-[11px] font-semibold text-[#475569]">
    {items.map((item) => (
      <span
        key={item.label}
        className="inline-flex items-center gap-1.5 whitespace-nowrap"
      >
        <span
          className="w-2.5 h-2.5 rounded-[3px] shrink-0"
          style={{ backgroundColor: item.color }}
        />
        <span>{item.label}</span>
      </span>
    ))}
  </div>
);

// Custom Tooltip for Bar Charts
const MetricTooltip = ({ active, payload, label, valueLabel, unit = '' }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0];

  return (
    <div className="bg-white rounded-[10px] border border-[#e8ecf3] shadow-[0_8px_20px_rgba(15,23,42,0.08)] px-3 py-2 text-xs">
      <p className="font-bold text-[#0f172a]">{label}</p>
      <p className="text-[#64748b] mt-0.5 font-medium">
        {valueLabel}:{' '}
        <span className="font-bold text-[#14306b] tabular-nums">
          {point.value}
          {unit}
        </span>
      </p>
    </div>
  );
};

// Custom Tooltip for Multi-Series Bar Charts
const MultiBarTooltip = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;
  const fullName = payload[0]?.payload?.fullMachineName || label;

  return (
    <div className="bg-white rounded-[10px] border border-[#e8ecf3] shadow-[0_8px_20px_rgba(15,23,42,0.08)] px-3 py-2 text-xs space-y-1">
      <p className="font-bold text-[#0f172a]">{fullName}</p>
      {payload.map((entry) => (
        <div
          key={entry.dataKey}
          className="flex items-center justify-between gap-4 text-[#64748b] font-medium tabular-nums"
        >
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-[3px] shrink-0"
              style={{ backgroundColor: entry.color }}
            />
            <span>{entry.name}:</span>
          </span>
          <span className="font-bold text-[#0f172a]">
            {Number(entry.value || 0).toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
};

// Custom Tooltip for Donut Charts
const DonutTooltip = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  return (
    <div className="bg-white rounded-[10px] border border-[#e8ecf3] shadow-[0_8px_20px_rgba(15,23,42,0.08)] px-3 py-2 text-xs">
      <div className="flex items-center gap-1.5">
        <span
          className="w-2 h-2 rounded-full shrink-0"
          style={{ backgroundColor: item.payload?.color }}
        />
        <span className="font-semibold text-[#0f172a]">{item.name}:</span>
        <span className="font-bold text-[#14306b] tabular-nums">
          {item.value}
        </span>
      </div>
    </div>
  );
};

// Empty State
const ChartEmptyState = ({ reason }) => (
  <div className="h-56 w-full rounded-[10px] bg-[#f8fafc] border border-dashed border-[#d9e0ee] flex flex-col items-center justify-center text-center px-6">
    <div className="w-9 h-9 rounded-[9px] bg-[#eef2f9] text-[#0c1bd6] flex items-center justify-center mb-2">
      <BarChart3 size={18} />
    </div>
    <p className="text-xs font-bold text-[#334155]">Data not available</p>
    <p className="text-[11px] text-[#64748b] mt-1 max-w-xs leading-relaxed">
      {reason}
    </p>
  </div>
);

// Reusable Donut Card Content (Ring on left, Legend on right)
const DonutCardBody = ({ data, total, centerLabel }) => {
  const safeTotal = total || 1;
  const activeSegments = data.filter((d) => Number(d.value) > 0);
  const trackData = [{ name: 'track', value: 1 }];

  return (
    <div className="flex items-center gap-5 pt-1">
      {/* 128x128 Ring Donut with 12px thickness (outerRadius=60, innerRadius=48) */}
      <div className="relative w-[128px] h-[128px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            {/* Background Track */}
            <Pie
              data={trackData}
              dataKey="value"
              cx="50%"
              cy="50%"
              innerRadius={48}
              outerRadius={60}
              fill={PALETTE.ringTrack}
              stroke="none"
              isAnimationActive={false}
              tooltipType="none"
            />
            {/* Active Non-Zero Segments */}
            {activeSegments.length > 0 && (
              <Pie
                data={activeSegments}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                startAngle={90}
                endAngle={-270}
                innerRadius={48}
                outerRadius={60}
                paddingAngle={activeSegments.length > 1 ? 3 : 0}
                stroke="none"
              >
                {activeSegments.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
            )}
            <Tooltip content={<DonutTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-[24px] font-bold text-[#0f172a] leading-none tabular-nums">
            {total}
          </span>
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#64748b] mt-1">
            {centerLabel}
          </span>
        </div>
      </div>

      {/* Right-side Legend separated by 1px #e8ecf3 lines */}
      <div className="flex-1 min-w-0 divide-y divide-[#e8ecf3] text-xs">
        {data.map((item) => {
          const pct = Math.round((Number(item.value || 0) / safeTotal) * 100);
          return (
            <div
              key={item.name}
              className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
            >
              <span className="inline-flex items-center gap-2 text-[#475569] font-medium min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate">{item.name}</span>
              </span>
              <div className="flex items-center gap-2 tabular-nums shrink-0">
                <span className="font-bold text-[#0f172a]">{item.value}</span>
                <span className="text-[11px] text-[#94a3b8] w-8 text-right">
                  {pct}%
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const Dashboard = () => {
  const { machines } = useMachines();
  const { pmTasks } = useMaintenance();
  const { spareParts } = useInventory();

  // Datasets (existing sources preserved; Machine Downtime Analysis removed)
  const mttrMonthlyData = TEMP_SAMPLE_MTTR_DATA;
  const mtbfMonthlyData = TEMP_SAMPLE_MTBF_DATA;
  const topBreakdownMachines = getTopBreakdownMachines(
    TEMP_SAMPLE_MACHINE_BREAKDOWNS,
    5
  );
  const machineProductionPerformance = buildMachineProductionPerformance(
    productionService.getMonitoringRecords()
  );

  // Averages for Reference Lines
  const mttrAvg =
    mttrMonthlyData.length > 0
      ? Number(
          (
            mttrMonthlyData.reduce((sum, d) => sum + Number(d.mttr || 0), 0) /
            mttrMonthlyData.length
          ).toFixed(1)
        )
      : 0;

  const mtbfAvg =
    mtbfMonthlyData.length > 0
      ? Math.round(
          mtbfMonthlyData.reduce((sum, d) => sum + Number(d.mtbf || 0), 0) /
            mtbfMonthlyData.length
        )
      : 0;

  // Machine Status Overview (uses shared MachineContext state, falls back to sample)
  const registeredMachines =
    machines.length > 0 ? machines : SAMPLE_MACHINE_STATUS;
  const machineStatusCounts = registeredMachines.reduce(
    (acc, m) => {
      const st = (m.status || '').toLowerCase();
      if (st.includes('breakdown')) acc.Breakdown += 1;
      else if (st.includes('pm') || st.includes('maintenance'))
        acc['Under Maintenance'] += 1;
      else if (st.includes('idle')) acc.Idle += 1;
      else acc.Running += 1;
      return acc;
    },
    { Running: 0, Idle: 0, 'Under Maintenance': 0, Breakdown: 0 }
  );
  const machineStatusDonutData = [
    { name: 'Running', value: machineStatusCounts.Running, color: PALETTE.midBlue },
    { name: 'Idle', value: machineStatusCounts.Idle, color: PALETTE.blueGrey },
    {
      name: 'Under Maintenance',
      value: machineStatusCounts['Under Maintenance'],
      color: PALETTE.lightBlue,
    },
    { name: 'Breakdown', value: machineStatusCounts.Breakdown, color: PALETTE.deepNavy },
  ];

  // Preventive Maintenance Status (uses shared MaintenanceContext state)
  const pmStatusCounts = pmTasks.reduce(
    (acc, t) => {
      if (acc[t.status] !== undefined) acc[t.status] += 1;
      return acc;
    },
    { Upcoming: 0, 'Due Today': 0, Overdue: 0, Completed: 0 }
  );
  const pmStatusDonutData = [
    { name: 'Upcoming', value: pmStatusCounts.Upcoming, color: PALETTE.blue },
    { name: 'Due Today', value: pmStatusCounts['Due Today'], color: PALETTE.lightBlue },
    { name: 'Overdue', value: pmStatusCounts.Overdue, color: PALETTE.deepNavy },
    { name: 'Completed', value: pmStatusCounts.Completed, color: PALETTE.midBlue },
  ];

  // Spare Parts Stock Status (uses shared InventoryContext state)
  const stockCounts = spareParts.reduce(
    (acc, p) => {
      const avail = Number(p.availableStock);
      const min = Number(p.minThreshold ?? p.minStockLevel ?? 0);
      if (avail <= 0) acc['Out of Stock'] += 1;
      else if (avail <= min) acc['Low Stock'] += 1;
      else acc['In Stock'] += 1;
      return acc;
    },
    { 'In Stock': 0, 'Low Stock': 0, 'Out of Stock': 0 }
  );
  const sparePartsDonutData = [
    { name: 'In Stock', value: stockCounts['In Stock'], color: PALETTE.midBlue },
    { name: 'Low Stock', value: stockCounts['Low Stock'], color: PALETTE.lightBlue },
    { name: 'Out of Stock', value: stockCounts['Out of Stock'], color: PALETTE.deepNavy },
  ];

  // Top Low Stock Spare Parts
  const liveLowStock = spareParts
    .filter(
      (p) =>
        Number(p.availableStock) <=
        Number(p.minThreshold ?? p.minStockLevel ?? 0)
    )
    .sort((a, b) => Number(a.availableStock) - Number(b.availableStock));
  const lowStockChartData = (
    liveLowStock.length > 0 ? liveLowStock : SAMPLE_LOW_STOCK_PARTS
  ).map((p) => ({
    partCode: p.partCode || String(p.partId ?? ''),
    description: p.description || p.partName || '',
    Available: Number(p.availableStock),
    MinReorder: Number(p.minThreshold ?? p.minStockLevel ?? 0),
    isOutOfStock: Number(p.availableStock) <= 0,
  }));

  return (
    <div className="grid grid-cols-1 min-[900px]:grid-cols-6 gap-[16px]">
      {/* ROW 1, LEFT (3 cols): Machine Breakdown Analysis */}
      <section className={`min-[900px]:col-span-3 ${CARD_CLASS}`}>
        <ChartCardHeader
          icon={TriangleAlert}
          title="Machine Breakdown Analysis"
          subtitle="Top 5 machines by breakdown count (highest to lowest)"
        />

        {topBreakdownMachines.length > 0 ? (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topBreakdownMachines}
                margin={{ top: 22, right: 12, left: -16, bottom: 14 }}
              >
                <CartesianGrid
                  stroke="#e8ecf3"
                  strokeDasharray="3 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="machineName"
                  interval={0}
                  axisLine={{ stroke: '#d9e0ee' }}
                  tickLine={false}
                  height={40}
                  tick={({ x, y, payload }) => {
                    const raw = String(payload?.value || '');
                    const lastSpace = raw.lastIndexOf(' ');
                    const line1 = lastSpace > 0 ? raw.slice(0, lastSpace) : raw;
                    const line2 = lastSpace > 0 ? raw.slice(lastSpace + 1) : '';

                    return (
                      <g transform={`translate(${x},${y})`}>
                        <text
                          x={0}
                          y={0}
                          textAnchor="middle"
                          fill="#64748b"
                          fontSize={10.5}
                          fontWeight={500}
                        >
                          <tspan x="0" dy="14">
                            {line1}
                          </tspan>
                          {line2 && (
                            <tspan x="0" dy="13">
                              {line2}
                            </tspan>
                          )}
                        </text>
                      </g>
                    );
                  }}
                />
                <YAxis
                  allowDecimals={false}
                  domain={[0, (dataMax) => Math.ceil(dataMax + 2)]}
                  tick={DASHBOARD_AXIS_TICK}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(238,242,249,0.5)' }}
                  content={<MetricTooltip valueLabel="Breakdowns" />}
                />
                <Bar
                  dataKey="breakdowns"
                  name="Breakdowns"
                  fill={PALETTE.navy}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                  activeBar={{ fillOpacity: 0.75 }}
                >
                  <LabelList
                    dataKey="breakdowns"
                    position="top"
                    offset={6}
                    style={{ fill: '#0f172a', fontSize: 13, fontWeight: 700 }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <ChartEmptyState reason="No machine breakdown records are available." />
        )}
      </section>

      {/* ROW 1, RIGHT (3 cols): Production Performance */}
      <section className={`min-[900px]:col-span-3 ${CARD_CLASS}`}>
        <ChartCardHeader
          icon={Factory}
          title="Production Performance"
          subtitle="Machine-wise target vs actual output"
          rightContent={
            <HeaderLegend
              items={[
                { label: 'Target', color: PALETTE.lightBlueGrey },
                { label: 'Actual', color: PALETTE.blue },
              ]}
            />
          }
        />

        {machineProductionPerformance.length > 0 ? (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={machineProductionPerformance}
                barGap={2}
                barCategoryGap="18%"
                margin={{ top: 10, right: 8, left: -12, bottom: 2 }}
              >
                <CartesianGrid
                  stroke="#e8ecf3"
                  strokeDasharray="3 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="machineLabel"
                  interval={0}
                  tick={DASHBOARD_AXIS_TICK}
                  axisLine={{ stroke: '#d9e0ee' }}
                  tickLine={false}
                  dy={6}
                />
                <YAxis
                  allowDecimals={false}
                  tickFormatter={(v) =>
                    v === 0
                      ? '0'
                      : `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`
                  }
                  tick={DASHBOARD_AXIS_TICK}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(238,242,249,0.5)' }}
                  content={<MultiBarTooltip />}
                />
                <Bar
                  dataKey="targetProduction"
                  name="Target"
                  fill={PALETTE.lightBlueGrey}
                  radius={[4, 4, 0, 0]}
                  barSize={11}
                  activeBar={{ fillOpacity: 0.75 }}
                />
                <Bar
                  dataKey="actualProduction"
                  name="Actual"
                  fill={PALETTE.blue}
                  radius={[4, 4, 0, 0]}
                  barSize={11}
                  activeBar={{ fillOpacity: 0.75 }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <ChartEmptyState reason="No machine-wise production performance data is available." />
        )}
      </section>

      {/* ROW 2, LEFT (3 cols): Monthly MTTR Trend */}
      <section className={`min-[900px]:col-span-3 ${CARD_CLASS}`}>
        <ChartCardHeader
          icon={Wrench}
          title="Monthly MTTR Trend"
          subtitle="Mean time to repair in hours"
          rightContent={<HeaderTag>Lower is better</HeaderTag>}
        />

        {mttrMonthlyData.length > 0 ? (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={mttrMonthlyData}
                margin={{ top: 12, right: 12, left: -14, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="#e8ecf3"
                  strokeDasharray="3 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  interval={0}
                  tickFormatter={(val) => String(val).slice(0, 3)}
                  tick={DASHBOARD_AXIS_TICK}
                  axisLine={{ stroke: '#d9e0ee' }}
                  tickLine={false}
                  dy={6}
                />
                <YAxis
                  domain={[0, 6]}
                  ticks={[0, 1.5, 3, 4.5, 6]}
                  tick={DASHBOARD_AXIS_TICK}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}h`}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(238,242,249,0.5)' }}
                  content={<MetricTooltip valueLabel="MTTR" unit="h" />}
                />
                <ReferenceLine
                  y={mttrAvg}
                  stroke={PALETTE.navy}
                  strokeDasharray="4 4"
                  strokeWidth={1.4}
                  label={{
                    value: `Avg ${mttrAvg}h`,
                    position: 'insideTopRight',
                    fill: PALETTE.navy,
                    fontSize: 10.5,
                    fontWeight: 700,
                  }}
                />
                <Bar
                  dataKey="mttr"
                  name="MTTR"
                  fill={PALETTE.blue}
                  radius={[4, 4, 0, 0]}
                  barSize={18}
                  activeBar={{ fillOpacity: 0.75 }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <ChartEmptyState reason="No completed breakdown repairs with valid repair start and completion timestamps." />
        )}
      </section>

      {/* ROW 2, RIGHT (3 cols): Monthly MTBF Trend */}
      <section className={`min-[900px]:col-span-3 ${CARD_CLASS}`}>
        <ChartCardHeader
          icon={Clock}
          title="Monthly MTBF Trend"
          subtitle="Mean time between failures in hours"
          rightContent={<HeaderTag>Higher is better</HeaderTag>}
        />

        {mtbfMonthlyData.length > 0 ? (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={mtbfMonthlyData}
                margin={{ top: 12, right: 12, left: -8, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="#e8ecf3"
                  strokeDasharray="3 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  interval={0}
                  tickFormatter={(val) => String(val).slice(0, 3)}
                  tick={DASHBOARD_AXIS_TICK}
                  axisLine={{ stroke: '#d9e0ee' }}
                  tickLine={false}
                  dy={6}
                />
                <YAxis
                  domain={[0, 300]}
                  ticks={[0, 100, 200, 300]}
                  tick={DASHBOARD_AXIS_TICK}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}h`}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(238,242,249,0.5)' }}
                  content={<MetricTooltip valueLabel="MTBF" unit="h" />}
                />
                <ReferenceLine
                  y={mtbfAvg}
                  stroke={PALETTE.navy}
                  strokeDasharray="4 4"
                  strokeWidth={1.4}
                  label={{
                    value: `Avg ${mtbfAvg}h`,
                    position: 'insideTopRight',
                    fill: PALETTE.navy,
                    fontSize: 10.5,
                    fontWeight: 700,
                  }}
                />
                <Bar
                  dataKey="mtbf"
                  name="MTBF"
                  fill={PALETTE.midBlue}
                  radius={[4, 4, 0, 0]}
                  barSize={18}
                  activeBar={{ fillOpacity: 0.75 }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <ChartEmptyState reason="Actual monthly machine operating hours are not yet recorded in the system." />
        )}
      </section>

      {/* ROW 3, COL 1 (2 cols): Machine Status Overview */}
      <section className={`min-[900px]:col-span-2 ${CARD_CLASS}`}>
        <ChartCardHeader
          icon={Cpu}
          title="Machine Status Overview"
          subtitle="Registered molding machines"
        />
        <DonutCardBody
          data={machineStatusDonutData}
          total={registeredMachines.length}
          centerLabel="TOTAL UNITS"
        />
      </section>

      {/* ROW 3, COL 2 (2 cols): Preventive Maintenance Status */}
      <section className={`min-[900px]:col-span-2 ${CARD_CLASS}`}>
        <ChartCardHeader
          icon={CalendarCheck}
          title="Preventive Maintenance Status"
          subtitle="Scheduled PM task breakdown"
        />
        <DonutCardBody
          data={pmStatusDonutData}
          total={pmTasks.length}
          centerLabel="PM TASKS"
        />
      </section>

      {/* ROW 3, COL 3 (2 cols): Spare Parts Stock Status */}
      <section className={`min-[900px]:col-span-2 ${CARD_CLASS}`}>
        <ChartCardHeader
          icon={Package}
          title="Spare Parts Stock Status"
          subtitle="Maintenance store inventory health"
        />
        <DonutCardBody
          data={sparePartsDonutData}
          total={spareParts.length}
          centerLabel="TOTAL SKUS"
        />
      </section>

      {/* ROW 4, LEFT (3 cols): Preventive Maintenance Completion Trend */}
      <section className={`min-[900px]:col-span-3 ${CARD_CLASS}`}>
        <ChartCardHeader
          icon={ClipboardCheck}
          title="Preventive Maintenance Completion Trend"
          subtitle="Monthly scheduled, completed, and pending PM tasks"
          rightContent={
            <HeaderLegend
              items={[
                { label: 'Scheduled', color: PALETTE.lightBlueGrey },
                { label: 'Completed', color: PALETTE.blue },
                { label: 'Pending', color: PALETTE.navy },
              ]}
            />
          }
        />

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={SAMPLE_PM_MONTHLY_TREND}
              barGap={2}
              margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
            >
              <CartesianGrid
                stroke="#e8ecf3"
                strokeDasharray="3 4"
                vertical={false}
              />
              <XAxis
                dataKey="month"
                tick={DASHBOARD_AXIS_TICK}
                axisLine={{ stroke: '#d9e0ee' }}
                tickLine={false}
                dy={6}
              />
              <YAxis
                tick={DASHBOARD_AXIS_TICK}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(238,242,249,0.5)' }}
                content={<MultiBarTooltip />}
              />
              <Bar
                dataKey="Scheduled"
                name="Scheduled"
                fill={PALETTE.lightBlueGrey}
                radius={[4, 4, 0, 0]}
                barSize={14}
                activeBar={{ fillOpacity: 0.75 }}
              />
              <Bar
                dataKey="Completed"
                name="Completed"
                fill={PALETTE.blue}
                radius={[4, 4, 0, 0]}
                barSize={14}
                activeBar={{ fillOpacity: 0.75 }}
              />
              <Bar
                dataKey="Pending"
                name="Pending"
                fill={PALETTE.navy}
                radius={[4, 4, 0, 0]}
                barSize={14}
                activeBar={{ fillOpacity: 0.75 }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* ROW 4, RIGHT (3 cols): Top Low Stock Spare Parts */}
      <section className={`min-[900px]:col-span-3 ${CARD_CLASS}`}>
        <ChartCardHeader
          icon={Layers}
          title="Top Low Stock Spare Parts"
          subtitle="Available stock vs minimum reorder quantity"
          rightContent={
            <HeaderLegend
              items={[
                { label: 'Min Reorder', color: PALETTE.lightBlueGrey },
                { label: 'Low Stock', color: PALETTE.lightBlue },
                { label: 'Out of Stock', color: PALETTE.deepNavy },
              ]}
            />
          }
        />

        <div className="h-48 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={lowStockChartData}
              layout="vertical"
              barGap={2}
              margin={{ top: 0, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                stroke="#e8ecf3"
                strokeDasharray="3 4"
                horizontal={false}
              />
              <XAxis
                type="number"
                tick={DASHBOARD_AXIS_TICK}
                axisLine={{ stroke: '#d9e0ee' }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="partCode"
                width={58}
                tick={DASHBOARD_AXIS_TICK}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'rgba(238,242,249,0.5)' }}
                content={<MultiBarTooltip />}
              />
              <Bar
                dataKey="MinReorder"
                name="Min Reorder"
                fill={PALETTE.lightBlueGrey}
                radius={[0, 4, 4, 0]}
                barSize={14}
                activeBar={{ fillOpacity: 0.75 }}
              />
              <Bar
                dataKey="Available"
                name="Available"
                fill={PALETTE.lightBlue}
                radius={[0, 4, 4, 0]}
                barSize={14}
                activeBar={{ fillOpacity: 0.75 }}
              >
                {lowStockChartData.map((entry) => (
                  <Cell
                    key={entry.partCode}
                    fill={
                      entry.isOutOfStock ? PALETTE.deepNavy : PALETTE.lightBlue
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-3 pt-2.5 border-t border-[#e8ecf3] divide-y divide-[#e8ecf3] text-xs">
          {lowStockChartData.map((part) => (
            <div
              key={part.partCode}
              className="py-1.5 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    backgroundColor: part.isOutOfStock
                      ? PALETTE.deepNavy
                      : PALETTE.lightBlue,
                  }}
                />
                <span className="font-semibold text-[#0f172a] shrink-0">
                  {part.partCode}
                </span>
                <span className="text-[#64748b] truncate">
                  {part.description}
                </span>
              </div>
              <span className="font-semibold tabular-nums shrink-0 text-[#334155]">
                <span
                  style={{
                    color: part.isOutOfStock ? PALETTE.deepNavy : PALETTE.navy,
                  }}
                >
                  {part.Available}
                </span>
                <span className="text-[#94a3b8]"> / {part.MinReorder}</span>
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export default Dashboard;
