import { useEffect, useMemo, useState } from 'react';
import { useSearchParams, useParams, useLocation, useNavigate } from 'react-router-dom';
import {
  Cpu,
  Clock,
  RefreshCw,
  Activity,
  Wrench,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Gauge,
  Thermometer,
  Zap,
  Layers,
  Loader2,
} from 'lucide-react';
import { machineService } from './machineService';
import { useMachines } from '../../context/MachineContext';
import { useBreakdowns } from '../../context/BreakdownContext';
import StatusBadge from '../../components/common/StatusBadge';
import TablePagination from '../../components/common/TablePagination';
import { usePagination } from '../../hooks/usePagination';
import {
  getMachineTelemetry,
  getMachineMockHistory,
} from './machineDetailsMockHistory';
import { formatDateTimeDisplay } from '../breakdowns/breakdownData';

const formatDurationCompact = (minutes) => {
  if (minutes === null || minutes === undefined || Number.isNaN(Number(minutes))) {
    return '—';
  }
  const mins = Math.max(0, Math.round(Number(minutes)));
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  if (hrs === 0) return `${rem}m`;
  return `${hrs}h ${rem}m`;
};

const getStatusVariant = (status) => {
  const s = String(status || '').toLowerCase();
  if (s === 'running' || s === 'resolved' || s === 'closed' || s === 'completed') {
    return 'green';
  }
  if (s === 'under breakdown' || s === 'critical') {
    return 'red';
  }
  if (s === 'under repair' || s.includes('pending') || s === 'idle') {
    return 'orange';
  }
  return 'blue';
};

const MachineDetails = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { machineId: routeMachineId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { machines, isMachinesLoading } = useMachines();
  const { breakdowns } = useBreakdowns();

  const isSubQuery =
    searchParams.get('type') === 'sub' || Boolean(location.state?.machine?.isSubMachine);
  const queryId = String(
    routeMachineId ||
      searchParams.get('id') ||
      location.state?.machine?.id ||
      machines[0]?.id ||
      ''
  ).trim();

  const [fetchedMachine, setFetchedMachine] = useState(null);
  const [isLoadingSingle, setIsLoadingSingle] = useState(false);

  useEffect(() => {
    let active = true;
    if (!queryId) return undefined;

    const loadSingle = async () => {
      setIsLoadingSingle(true);
      try {
        const res = isSubQuery
          ? await machineService.fetchSubMachineById(queryId)
          : await machineService.fetchMachineById(queryId);
        if (active && res) {
          setFetchedMachine(
            isSubQuery
              ? {
                  ...res,
                  isSubMachine: true,
                  equipmentType: res.subCategory || 'Sub-Machine',
                }
              : res
          );
        }
      } catch {
        // Fall back gracefully to live list / navigation state
      } finally {
        if (active) setIsLoadingSingle(false);
      }
    };

    loadSingle();
    return () => {
      active = false;
    };
  }, [queryId, isSubQuery]);

  const machine = useMemo(() => {
    if (fetchedMachine && String(fetchedMachine.id) === queryId) {
      return fetchedMachine;
    }
    if (
      location.state?.machine &&
      String(location.state.machine.id) === queryId
    ) {
      return location.state.machine;
    }
    const fromList = machines.find((m) => String(m.id) === queryId);
    if (fromList) return fromList;
    return machines[0] || null;
  }, [fetchedMachine, location.state, machines, queryId]);

  const groupedMachineOptions = useMemo(() => {
    const groups = new Map();
    machines.forEach((m) => {
      const groupName = m.equipmentType || m.MainMachine || 'Machines';
      if (!groups.has(groupName)) groups.set(groupName, []);
      groups.get(groupName).push(m);
    });
    return Array.from(groups.entries());
  }, [machines]);

  const telemetry = useMemo(() => getMachineTelemetry(machine), [machine]);
  const mockHistory = useMemo(() => getMachineMockHistory(machine), [machine]);

  // Pull real API breakdowns linked to this machine first; fall back to deterministic placeholders
  const recentBreakdowns = useMemo(() => {
    if (!machine) return [];
    const liveMatches = (breakdowns || [])
      .filter((b) => String(b.machineId) === String(machine.id))
      .slice(0, 5)
      .map((b) => ({
        id: b.breakdownId,
        title: b.problemDescription || 'Machine Breakdown Incident',
        date: formatDateTimeDisplay(b.startTime || b.breakdownStartTime),
        technician:
          b.attendedBy ||
          b.assignedEngineer ||
          b.complainBy ||
          'Maintenance Team',
        status: b.status || 'Open',
        downtime: formatDurationCompact(b.downtimeMinutes),
      }));

    return liveMatches.length > 0 ? liveMatches : mockHistory.breakdownHistory;
  }, [breakdowns, machine, mockHistory.breakdownHistory]);

  const maintenancePagination = usePagination(
    mockHistory.maintenanceHistory,
    5,
    machine?.id || ''
  );

  const handleMachineChange = (nextId) => {
    if (!nextId) return;
    if (routeMachineId) {
      navigate(`/machines/${encodeURIComponent(nextId)}`);
    } else {
      setSearchParams({ id: nextId });
    }
  };

  if ((isMachinesLoading || isLoadingSingle) && !machine) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-12 flex flex-col items-center justify-center gap-3 text-xs font-semibold text-[#64748b]">
        <Loader2 className="w-6 h-6 animate-spin text-[#0b57d0]" />
        <span>Loading machine details from server...</span>
      </div>
    );
  }

  if (!machine) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-10 text-center space-y-4">
        <p className="text-sm font-bold text-[#0f172a]">
          Machine record not found.
        </p>
        <button
          type="button"
          onClick={() => navigate('/machines')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Machine Status</span>
        </button>
      </div>
    );
  }

  const displayId = machine.isSubMachine
    ? `SUB-${machine.id}`
    : String(machine.id);
  const equipmentType =
    machine.equipmentType || machine.MainMachine || 'Machine';
  const operationalStatus = machine.status || 'Running';

  const specFields = [
    { label: 'Machine ID', value: displayId, isBlue: true },
    { label: 'Machine Name', value: machine.name || machine.MachineName },
    { label: 'Category', value: machine.category ?? machine.Category },
    { label: 'Model', value: machine.model ?? machine.Model },
    { label: 'Make', value: machine.make ?? machine.Make },
    { label: 'Type', value: machine.type ?? machine.Type },
    { label: 'Serial No', value: machine.serialNo ?? machine.SerialNo },
    {
      label: 'Year of Manufacture',
      value: machine.yearOfManufacture || machine.YearOfManu,
    },
    {
      label: 'Installation Date',
      value: machine.installationDate ?? machine.InstalLDate,
    },
    { label: 'Drive / Motor Rating', value: telemetry.motorRating },
    { label: 'Hydraulic / Barrel Temp', value: telemetry.oilTemp },
  ];

  return (
    <div className="space-y-5">
      {/* 1. Top Machine Header Card */}
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-4 sm:p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate('/machines')}
            className="p-2.5 rounded-xl bg-[#f3f6fb] hover:bg-[#eef4ff] text-[#334155] hover:text-[#0b57d0] transition-colors cursor-pointer shrink-0"
            title="Back to Machine Status"
            aria-label="Back to Machine Status"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-xs font-extrabold text-[#0b57d0] bg-[#eef4ff] px-2.5 py-0.5 rounded-lg">
                {displayId}
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0f172a] truncate">
                {machine.name || machine.MachineName}
              </h2>
              <StatusBadge
                status={operationalStatus}
                variant={getStatusVariant(operationalStatus)}
                className="px-2.5 py-0.5 text-xs"
              />
            </div>
            <p className="text-xs font-medium text-[#64748b] mt-0.5 truncate">
              {equipmentType}
              {telemetry.line ? ` • ${telemetry.line}` : ''}
            </p>
          </div>
        </div>

        {/* Select Machine Dropdown */}
        <div className="flex items-center gap-2.5 shrink-0">
          <label
            htmlFor="machine-details-select"
            className="text-xs font-bold text-[#64748b] whitespace-nowrap"
          >
            Select Machine:
          </label>
          <select
            id="machine-details-select"
            value={machine.isSubMachine ? '' : String(machine.id)}
            onChange={(e) => handleMachineChange(e.target.value)}
            className="h-9 max-w-[260px] px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
          >
            {machine.isSubMachine && (
              <option value="">
                {displayId} — {machine.name}
              </option>
            )}
            {groupedMachineOptions.map(([group, groupItems]) => (
              <optgroup key={group} label={group}>
                {groupItems.map((m) => (
                  <option key={m.id} value={String(m.id)}>
                    {m.id} — {m.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </div>

      {/* 2. 4 KPI Summary Cards Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#eef4ff] text-[#0b57d0] flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#475569]">Running Hours</p>
            <h3 className="text-2xl font-extrabold text-[#0f172a] mt-0.5 truncate">
              {telemetry.runningHours}
            </h3>
            <p className="text-[11px] font-medium text-[#94a3b8]">
              Cumulative shift hours
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#f3eefe] text-[#7c3aed] flex items-center justify-center shrink-0">
            <RefreshCw className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#475569]">
              Stroke / Cycle Counter
            </p>
            <h3 className="text-2xl font-extrabold text-[#0f172a] mt-0.5 truncate">
              {telemetry.strokeCountFormatted}
            </h3>
            <p className="text-[11px] font-medium text-[#94a3b8]">
              PM threshold: {telemetry.pmThresholdFormatted} shots
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#e8f8ef] text-[#16a34a] flex items-center justify-center shrink-0">
            <Activity className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#475569]">
              Machine Availability
            </p>
            <h3 className="text-2xl font-extrabold text-[#0f172a] mt-0.5 truncate">
              {telemetry.availability}
            </h3>
            <p className="text-[11px] font-medium text-[#94a3b8]">
              OEE Index: {telemetry.oee}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#fff4e5] text-[#ea580c] flex items-center justify-center shrink-0">
            <Gauge className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#475569]">
              Avg. Cycle Time
            </p>
            <h3 className="text-2xl font-extrabold text-[#0f172a] mt-0.5 truncate">
              {telemetry.cycleTime}
            </h3>
            <p className="text-[11px] font-medium text-[#94a3b8]">
              Oil Temp: {telemetry.oilTemp}
            </p>
          </div>
        </div>
      </section>

      {/* 3. Middle 2-Column Section: Specifications + Live Status Overview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left Card (7 cols): Machine Information & Specifications */}
        <section className="xl:col-span-7 bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-6">
          <div className="flex items-center justify-between border-b border-[#f1f5f9] pb-4 mb-5">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Machine Information &amp; Specifications
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Technical parameters and factory line configuration
              </p>
            </div>
            <Cpu className="w-5 h-5 text-[#0b57d0] shrink-0" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {specFields.map((field) => (
              <div
                key={field.label}
                className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7]"
              >
                <p className="text-xs font-medium text-[#64748b]">
                  {field.label}
                </p>
                <p
                  className={`text-sm font-extrabold mt-1 break-words ${
                    field.isBlue ? 'text-[#0b57d0]' : 'text-[#0f172a]'
                  }`}
                >
                  {field.value !== undefined &&
                  field.value !== null &&
                  String(field.value).trim() !== ''
                    ? field.value
                    : '—'}
                </p>
              </div>
            ))}

            <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7]">
              <p className="text-xs font-medium text-[#64748b]">
                Current Operational Status
              </p>
              <div className="mt-1.5">
                <StatusBadge
                  status={operationalStatus}
                  variant={getStatusVariant(operationalStatus)}
                  className="px-2.5 py-0.5 text-xs"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Right Card (5 cols): Machine Status Overview */}
        <section className="xl:col-span-5 bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3 border-b border-[#f1f5f9] pb-4 mb-5">
              <div>
                <h3 className="text-lg font-extrabold text-[#0f172a]">
                  Machine Status Overview
                </h3>
                <p className="text-xs font-medium text-[#64748b] mt-0.5">
                  Subsystem health &amp; stroke cycle utilization
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#eef4ff] text-[#0b57d0] text-xs font-bold shrink-0">
                Live Telemetry
              </span>
            </div>

            <div className="space-y-3.5">
              <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs font-semibold text-[#334155]">
                  <Thermometer className="w-4 h-4 text-[#0b57d0] shrink-0" />
                  <span>Barrel Heater Zones (1-4)</span>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#e8f8ef] text-[#15803d] text-xs font-bold whitespace-nowrap">
                  {telemetry.barrelTempStatus}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs font-semibold text-[#334155]">
                  <Zap className="w-4 h-4 text-[#0b57d0] shrink-0" />
                  <span>Servo Clamping Pressure</span>
                </div>
                <span className="text-xs font-extrabold text-[#0f172a] whitespace-nowrap">
                  {telemetry.clampingPressure}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs font-semibold text-[#334155]">
                  <Layers className="w-4 h-4 text-[#0b57d0] shrink-0" />
                  <span>Active Mold Tooling ID</span>
                </div>
                <span className="text-xs font-extrabold text-[#0f172a] whitespace-nowrap">
                  {telemetry.activeMoldId}
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Progress Bar */}
          <div className="pt-6 mt-6 border-t border-[#f1f5f9]">
            <div className="flex items-center justify-between text-xs font-bold mb-2">
              <span className="text-[#334155]">PM Stroke Counter Progress</span>
              <span className="text-[#0b57d0]">
                {telemetry.strokeCountFormatted} / {telemetry.pmThresholdFormatted}
              </span>
            </div>
            <div className="w-full h-2.5 bg-[#e2e8f0] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0b57d0] rounded-full transition-all duration-300"
                style={{ width: `${telemetry.pmProgressPercent}%` }}
              />
            </div>
          </div>
        </section>
      </div>

      {/* 4. Bottom 2-Column History Section */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left Card (7 cols): Maintenance History */}
        <section className="xl:col-span-7 bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="p-6 border-b border-[#f1f5f9] flex items-center justify-between">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Maintenance History
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Preventive and corrective maintenance log for {displayId}
              </p>
            </div>
            <Wrench className="w-5 h-5 text-[#0b57d0]" />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                  <th className="py-3.5 px-5 whitespace-nowrap">
                    Maintenance Date
                  </th>
                  <th className="py-3.5 px-5 whitespace-nowrap">
                    Maintenance Type
                  </th>
                  <th className="py-3.5 px-5">Description</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Technician</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
                {maintenancePagination.paginatedItems.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-[#f8fafc]/80 transition-colors"
                  >
                    <td className="py-4 px-5 font-semibold text-[#0f172a] whitespace-nowrap">
                      {item.date}
                    </td>
                    <td className="py-4 px-5 font-bold text-[#0b57d0] whitespace-nowrap">
                      {item.type}
                    </td>
                    <td className="py-4 px-5 text-[#475569] max-w-xs leading-relaxed">
                      {item.description}
                    </td>
                    <td className="py-4 px-5 text-[#334155] font-medium whitespace-nowrap">
                      {item.technician}
                    </td>
                    <td className="py-4 px-5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-[#e8f8ef] text-[#15803d]">
                        <CheckCircle2 className="w-3 h-3" />
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <TablePagination
            currentPage={maintenancePagination.currentPage}
            totalPages={maintenancePagination.totalPages}
            totalItems={maintenancePagination.totalItems}
            startItem={maintenancePagination.startItem}
            endItem={maintenancePagination.endItem}
            onPageChange={maintenancePagination.setCurrentPage}
          />
        </section>

        {/* Right Card (5 cols): Recent Breakdown History */}
        <section className="xl:col-span-5 bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="p-6 border-b border-[#f1f5f9] flex items-center justify-between">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Recent Breakdown History
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Past fault incidents logged on {displayId}
              </p>
            </div>
            <AlertTriangle className="w-5 h-5 text-[#dc2626]" />
          </div>

          <div className="p-5 space-y-3">
            {recentBreakdowns.map((bd) => (
              <div
                key={bd.id}
                className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7] flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-extrabold text-[#0b57d0]">
                      {bd.id}
                    </span>
                    <span className="text-xs font-bold text-[#0f172a]">
                      {bd.title}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748b] mt-1">
                    {bd.date} • Technician:{' '}
                    <strong className="text-[#334155]">{bd.technician}</strong>
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <StatusBadge
                    status={bd.status}
                    variant={getStatusVariant(bd.status)}
                    className="px-2.5 py-0.5 text-[11px]"
                  />
                  <p className="text-[11px] font-bold text-[#64748b] mt-1.5">
                    Downtime: {bd.downtime}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

export default MachineDetails;
