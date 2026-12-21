import { useState } from 'react';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import {
  Layers,
  Gauge,
  RefreshCw,
  Clock,
  Cpu,
  Wrench,
  Repeat,
  ArrowLeft,
  CheckCircle2,
  Shield,
  Thermometer,
  Plus,
} from 'lucide-react';
import { useAssets } from '../../../context/AssetContext';
import StatusBadge from '../../../components/common/StatusBadge';
import TablePagination from '../../../components/common/TablePagination';
import Modal from '../../../components/common/Modal';
import { usePagination } from '../../../hooks/usePagination';
import { MOULD_TYPES } from '../assetData';

const inputCls =
  'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]';

const MouldDetails = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    moulds,
    machines,
    mouldServiceLogs,
    mouldAssignments,
    logMouldShots,
    addMouldServiceLog,
    assignMouldToMachine,
  } = useAssets();

  const queryId = searchParams.get('id') || location.state?.mould?.id || moulds[0]?.id;
  const mould = moulds.find((m) => m.id === queryId) || location.state?.mould || moulds[0];

  const [isShotsModalOpen, setIsShotsModalOpen] = useState(false);
  const [addedShots, setAddedShots] = useState('1200');

  const [isMaintModalOpen, setIsMaintModalOpen] = useState(false);
  const [maintForm, setMaintForm] = useState({
    category: 'Preventive Cleaning',
    title: '',
    technician: 'Vikram Singh',
    durationHrs: '2.5',
    notes: '',
  });

  const [isMountModalOpen, setIsMountModalOpen] = useState(false);
  const [mountForm, setMountForm] = useState({
    machineId: mould?.assignedMachineId || 'IMM-01',
    setupBy: 'Rohan Sharma',
    setupTimeMins: '40',
    notes: '',
  });

  const mouldLogs = mould
    ? mouldServiceLogs.filter((l) => l.mouldId === mould.id)
    : [];
  const mouldMountLogs = mould
    ? mouldAssignments.filter((a) => a.mouldId === mould.id)
    : [];

  const maintenancePagination = usePagination(
    mouldLogs.length > 0 ? mouldLogs : mouldServiceLogs,
    5,
    mould?.id
  );

  if (!mould) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-8 text-center">
        <p className="text-sm font-bold text-[#0f172a]">No mould records available.</p>
        <button
          type="button"
          onClick={() => navigate('/assets/moulds')}
          className="mt-4 px-4 py-2 rounded-xl bg-[#0c1bd6] text-white text-xs font-bold cursor-pointer"
        >
          Back to Moulds
        </button>
      </div>
    );
  }

  const remainingShots = Math.max(
    0,
    (mould.ratedLifeShots || 100000) - (mould.totalShots || 0)
  );
  const remainingPct = Math.max(
    0,
    Math.round((remainingShots / (mould.ratedLifeShots || 100000)) * 100)
  );
  const lifeUsedPct = Math.min(100, 100 - remainingPct);

  const specFields = [
    ['Mould ID', mould.id],
    ['Mould Name', mould.name],
    ['Mould Type', mould.mouldType || '—'],
    ['Make', mould.make || '—'],
    ['Model', mould.model || '—'],
    ['Serial Number', mould.serialNo || '—'],
    ['Number of Cavities', `${mould.cavities} Cavities`],
    ['Compatible Machine(s)', (mould.compatibleMachines || []).join(', ') || '—'],
    ['Location', mould.location || mould.currentLocation || '—'],
    ['Installation Date', mould.installationDate || '—'],
    ['Remarks', mould.remarks || '—'],
  ];

  const telemetryRows = [
    [Shield, 'Core / Cavity Material', mould.steelGrade, true],
    [Thermometer, 'Cooling Circuits', `${mould.coolingCircuits || 6} Balanced Circuits`],
    [Cpu, 'Compatible Presses', (mould.compatibleMachines || []).join(', ') || '—'],
    [Layers, 'Current Location', mould.currentLocation || 'Tool Room'],
  ];

  const handleLogShots = (e) => {
    e.preventDefault();
    logMouldShots(mould.id, addedShots);
    setIsShotsModalOpen(false);
  };

  const handleAddMaintenance = (e) => {
    e.preventDefault();
    if (!maintForm.title.trim()) return;
    addMouldServiceLog({
      mouldId: mould.id,
      mouldName: mould.name,
      category: maintForm.category,
      title: maintForm.title.trim(),
      date: new Date().toISOString().slice(0, 10),
      technician: maintForm.technician.trim() || 'Technician',
      durationHrs: Number(maintForm.durationHrs) || 2,
      status: 'Completed',
      notes: maintForm.notes.trim(),
    });
    setIsMaintModalOpen(false);
    setMaintForm((prev) => ({ ...prev, title: '', notes: '' }));
  };

  const handleMountSubmit = (e) => {
    e.preventDefault();
    const targetMachine = machines.find((m) => m.id === mountForm.machineId);
    assignMouldToMachine({
      mouldId: mould.id,
      mouldName: mould.name,
      machineId: mountForm.machineId,
      machineName: targetMachine?.name || 'Tool Room',
      line: targetMachine?.line || 'Tool Room',
      setupBy: mountForm.setupBy,
      setupTimeMins: mountForm.setupTimeMins,
      notes: mountForm.notes.trim() || 'Changeover completed.',
    });
    setIsMountModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Top Bar: Back to Moulds + Mould Selector */}
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-4 sm:p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/assets/moulds')}
            className="p-2 rounded-xl bg-[#f3f6fb] hover:bg-[#eef4ff] text-[#334155] hover:text-[#0c1bd6] transition-colors cursor-pointer"
            title="Back to Moulds Management"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-extrabold text-[#0c1bd6] bg-[#eef4ff] px-2.5 py-0.5 rounded-lg">
                {mould.id}
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0f172a]">
                {mould.name}
              </h2>
              <StatusBadge status={mould.status} className="px-2.5 py-0.5 text-xs" />
            </div>
            <p className="text-xs font-medium text-[#64748b] mt-0.5">
              {mould.runnerCategory || 'Hot Runner'} • {mould.partNumber}
            </p>
          </div>
        </div>

        {/* Switch Mould Dropdown */}
        <div className="flex items-center gap-2.5">
          <label className="text-xs font-bold text-[#64748b] whitespace-nowrap">
            Select Mould:
          </label>
          <select
            value={mould.id}
            onChange={(e) => setSearchParams({ id: e.target.value })}
            className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
          >
            {MOULD_TYPES.map((group) => {
              const groupItems = moulds.filter(
                (m) => (m.mouldType || MOULD_TYPES[0]) === group
              );
              if (groupItems.length === 0) return null;
              return (
                <optgroup key={group} label={group}>
                  {groupItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id} — {m.name}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </div>
      </div>

      {/* 4 Tooling & Lifecycle KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#eef4ff] text-[#0c1bd6] flex items-center justify-center shrink-0">
            <RefreshCw className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#475569]">Total Shot Count</p>
            <h3 className="text-2xl font-extrabold text-[#0f172a] mt-0.5">
              {(mould.totalShots || 0).toLocaleString()}
            </h3>
            <p className="text-[11px] font-medium text-[#94a3b8]">
              Rated life: {(mould.ratedLifeShots || 100000).toLocaleString()} shots
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#e8f8ef] text-[#16a34a] flex items-center justify-center shrink-0">
            <Gauge className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#475569]">Remaining Tool Life</p>
            <h3 className="text-2xl font-extrabold text-[#0f172a] mt-0.5">{remainingPct}%</h3>
            <p className="text-[11px] font-medium text-[#94a3b8]">
              {remainingShots.toLocaleString()} shots remaining
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#f3eefe] text-[#7c3aed] flex items-center justify-center shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#475569]">Standard Cycle Time</p>
            <h3 className="text-2xl font-extrabold text-[#0f172a] mt-0.5">
              {mould.cycleTime || '28.0 sec'}
            </h3>
            <p className="text-[11px] font-medium text-[#94a3b8]">
              {mould.cavities} Cavities • {mould.weightKg} kg
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#fff4e5] text-[#ea580c] flex items-center justify-center shrink-0">
            <Cpu className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#475569]">Compatible Tonnage</p>
            <h3 className="text-2xl font-extrabold text-[#0f172a] mt-0.5">
              {mould.tonnageRange}
            </h3>
            <p className="text-[11px] font-medium text-[#94a3b8]">
              Last PM: {mould.lastServiceDate || '—'}
            </p>
          </div>
        </div>
      </section>

      {/* Mould Specifications & Tool Life Overview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Specifications Card (7 cols) */}
        <section className="xl:col-span-7 bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-6">
          <div className="flex items-center justify-between border-b border-[#f1f5f9] pb-4 mb-5">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Mould Information &amp; Tooling Specifications
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Cavity layout, steel grade, dimensions, and compatible machine parameters
              </p>
            </div>
            <Layers className="w-5 h-5 text-[#0c1bd6]" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {specFields.map(([label, value]) => (
              <div key={label} className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7]">
                <p className="text-xs font-medium text-[#64748b]">{label}</p>
                <p
                  className={`text-sm font-extrabold mt-1 ${
                    label === 'Mould ID / Tool Code' ? 'text-[#0c1bd6]' : 'text-[#0f172a]'
                  }`}
                >
                  {value || '—'}
                </p>
              </div>
            ))}
            <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7]">
              <p className="text-xs font-medium text-[#64748b]">Current Tooling Status</p>
              <StatusBadge status={mould.status} className="px-2.5 py-0.5 text-xs mt-1" />
            </div>
          </div>
        </section>

        {/* Health & Tool Life Overview (5 cols) */}
        <section className="xl:col-span-5 bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-[#f1f5f9] pb-4 mb-5">
              <div>
                <h3 className="text-lg font-extrabold text-[#0f172a]">
                  Mould Health &amp; Lifecycle
                </h3>
                <p className="text-xs font-medium text-[#64748b] mt-0.5">
                  Tooling integrity &amp; shot-life utilization
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsShotsModalOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Shots</span>
              </button>
            </div>

            <div className="space-y-3.5">
              {telemetryRows.map(([Icon, label, value, badge]) => (
                <div
                  key={label}
                  className="p-3.5 rounded-xl bg-[#f4f7fb] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 text-[#0c1bd6]" />
                    <span className="text-xs font-semibold text-[#334155]">{label}</span>
                  </div>
                  <span
                    className={
                      badge
                        ? 'text-xs font-bold text-[#15803d] bg-[#e8f8ef] px-2.5 py-0.5 rounded-full'
                        : 'text-xs font-bold text-[#0f172a]'
                    }
                  >
                    {value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#f1f5f9]">
            <div className="flex items-center justify-between text-xs font-bold mb-1.5">
              <span className="text-[#475569]">Tool Life Utilization</span>
              <span className="text-[#0c1bd6]">
                {(mould.totalShots || 0).toLocaleString()} /{' '}
                {(mould.ratedLifeShots || 100000).toLocaleString()} shots ({lifeUsedPct}%)
              </span>
            </div>
            <div className="w-full h-2 bg-[#e2e8f0] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  lifeUsedPct >= 90
                    ? 'bg-[#dc2626]'
                    : lifeUsedPct >= 75
                    ? 'bg-[#ea580c]'
                    : 'bg-[#0c1bd6]'
                }`}
                style={{ width: `${lifeUsedPct}%` }}
              />
            </div>
          </div>
        </section>
      </div>

      {/* Maintenance History & Mounting History */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Maintenance & Refurb History Table (7 cols) */}
        <section className="xl:col-span-7 bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="p-6 border-b border-[#f1f5f9] flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Maintenance &amp; Cleaning History
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Preventive cleaning, polishing, and refurbishment logs for {mould.id}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsMaintModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Log Maintenance</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                  <th className="py-3.5 px-5">Date</th>
                  <th className="py-3.5 px-5">Type</th>
                  <th className="py-3.5 px-5">Work Performed</th>
                  <th className="py-3.5 px-5">Technician</th>
                  <th className="py-3.5 px-5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
                {maintenancePagination.paginatedItems.map((item) => (
                  <tr key={item.id} className="hover:bg-[#f8fafc]/80 transition-colors">
                    <td className="py-3.5 px-5 font-semibold text-[#0f172a] whitespace-nowrap">
                      {item.date}
                    </td>
                    <td className="py-3.5 px-5 font-bold text-[#0c1bd6] whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="py-3.5 px-5 text-[#475569] max-w-xs">{item.title}</td>
                    <td className="py-3.5 px-5 text-[#334155] font-medium whitespace-nowrap">
                      {item.technician}
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap">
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

        {/* Machine Mounting & Changeover History (5 cols) */}
        <section className="xl:col-span-5 bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
          <div className="p-6 border-b border-[#f1f5f9] flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Mounting &amp; Assignment History
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Press changeovers and setup records for {mould.id}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsMountModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Assign Press</span>
            </button>
          </div>

          <div className="p-5 space-y-3">
            {(mouldMountLogs.length > 0 ? mouldMountLogs : mouldAssignments.slice(0, 3)).map(
              (asg) => (
                <div
                  key={asg.id}
                  className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7] flex items-start justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-extrabold text-[#0c1bd6]">
                        {asg.machineId}
                      </span>
                      <span className="text-xs font-bold text-[#0f172a]">
                        {asg.machineName}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748b] mt-1">
                      {asg.mountedAt} • Setup by:{' '}
                      <strong className="text-[#334155]">{asg.setupBy}</strong>
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <StatusBadge
                      status={asg.status}
                      variant={asg.status === 'Mounted' ? 'green' : 'slate'}
                      className="px-2.5 py-0.5 text-[11px]"
                    />
                    <p className="text-[11px] font-bold text-[#64748b] mt-1">
                      Setup: {asg.setupTimeMins} mins
                    </p>
                  </div>
                </div>
              )
            )}
          </div>
        </section>
      </div>

      {/* Log Shots Modal */}
      <Modal
        isOpen={isShotsModalOpen}
        onClose={() => setIsShotsModalOpen(false)}
        title={`Log Shot Count — ${mould.id}`}
        subtitle="Add production cycles to cumulative tool life"
        maxWidth="max-w-sm"
      >
        <form onSubmit={handleLogShots} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-[#334155] mb-1.5">Shots Produced</label>
            <input
              type="number"
              min="1"
              required
              value={addedShots}
              onChange={(e) => setAddedShots(e.target.value)}
              className={inputCls}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsShotsModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-[#f1f5f9] text-[#334155] font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#0c1bd6] text-white font-bold cursor-pointer"
            >
              Add Shots
            </button>
          </div>
        </form>
      </Modal>

      {/* Log Maintenance Modal */}
      <Modal
        isOpen={isMaintModalOpen}
        onClose={() => setIsMaintModalOpen(false)}
        title={`Log Maintenance — ${mould.id}`}
        subtitle="Record cleaning, inspection, or refurbishment"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddMaintenance} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-[#334155] mb-1.5">Category</label>
            <select
              value={maintForm.category}
              onChange={(e) => setMaintForm({ ...maintForm, category: e.target.value })}
              className={inputCls}
            >
              <option value="Preventive Cleaning">Preventive Cleaning</option>
              <option value="Inspection">Inspection</option>
              <option value="Refurbishment">Refurbishment</option>
            </select>
          </div>
          <div>
            <label className="block font-bold text-[#334155] mb-1.5">Work Performed *</label>
            <input
              type="text"
              required
              value={maintForm.title}
              onChange={(e) => setMaintForm({ ...maintForm, title: e.target.value })}
              placeholder="e.g. Cavity Polishing & Vent Cleaning"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">Technician</label>
              <input
                type="text"
                value={maintForm.technician}
                onChange={(e) =>
                  setMaintForm({ ...maintForm, technician: e.target.value })
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">Duration (hrs)</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={maintForm.durationHrs}
                onChange={(e) =>
                  setMaintForm({ ...maintForm, durationHrs: e.target.value })
                }
                className={inputCls}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsMaintModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-[#f1f5f9] text-[#334155] font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#0c1bd6] text-white font-bold cursor-pointer"
            >
              Save Log
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign Press Modal */}
      <Modal
        isOpen={isMountModalOpen}
        onClose={() => setIsMountModalOpen(false)}
        title={`Assign Press — ${mould.id}`}
        subtitle="Mount mould onto an injection machine or return to Tool Room"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleMountSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block font-bold text-[#334155] mb-1.5">Target Machine</label>
            <select
              value={mountForm.machineId}
              onChange={(e) => setMountForm({ ...mountForm, machineId: e.target.value })}
              className={inputCls}
            >
              <option value="">Unassign (Return to Tool Room)</option>
              {machines
                .filter((m) => m.id.startsWith('IMM-'))
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">Setup By</label>
              <input
                type="text"
                value={mountForm.setupBy}
                onChange={(e) => setMountForm({ ...mountForm, setupBy: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Setup Time (mins)
              </label>
              <input
                type="number"
                min="5"
                value={mountForm.setupTimeMins}
                onChange={(e) =>
                  setMountForm({ ...mountForm, setupTimeMins: e.target.value })
                }
                className={inputCls}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsMountModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-[#f1f5f9] text-[#334155] font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#0c1bd6] text-white font-bold cursor-pointer"
            >
              Confirm Assignment
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default MouldDetails;
