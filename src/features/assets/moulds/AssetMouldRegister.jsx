import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, Layers, ArrowRight } from 'lucide-react';
import { useAssets } from '../../../context/AssetContext';
import { MOULD_STATUSES, STEEL_GRADES } from '../assetData';
import StatusBadge from '../../../components/common/StatusBadge';

const inputCls =
  'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:bg-white focus:border-[#0c1bd6]';

const AssetMouldRegister = () => {
  const navigate = useNavigate();
  const { moulds, machines, registerMould } = useAssets();

  const getNextMouldId = () => `MLD-SG-${800 + moulds.length + 1}`;

  const [form, setForm] = useState({
    id: getNextMouldId(),
    name: '',
    partNumber: '',
    customer: '',
    cavities: '2',
    steelGrade: STEEL_GRADES[0],
    dimensions: '',
    weightKg: '',
    runnerType: 'Hot Runner (2-Drop)',
    ejectionType: 'Hydraulic Ejector Plate',
    coolingCircuits: '6',
    compatibleMachines: 'IMM-01, IMM-03',
    tonnageRange: '150T – 220T',
    ratedLifeShots: '100000',
    refurbIntervalShots: '50000',
    totalShots: '0',
    currentLocation: 'Tool Room Rack A-01',
    assignedMachineId: '',
    status: 'In Tool Room',
    remarks: '',
  });

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!form.id.trim() || !form.name.trim() || !form.partNumber.trim()) {
      setError('Please fill in Mould ID, Mould Name, and Part Number.');
      return;
    }
    if (moulds.some((m) => m.id.toLowerCase() === form.id.trim().toLowerCase())) {
      setError(`Mould ID "${form.id.trim()}" already exists.`);
      return;
    }

    const compatList = form.compatibleMachines
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const today = new Date().toISOString().slice(0, 10);

    registerMould({
      id: form.id.trim().toUpperCase(),
      name: form.name.trim(),
      partNumber: form.partNumber.trim().toUpperCase(),
      customer: form.customer.trim() || 'Internal Program',
      cavities: Number(form.cavities) || 1,
      steelGrade: form.steelGrade,
      dimensions: form.dimensions.trim() || '500 × 400 × 350 mm',
      weightKg: Number(form.weightKg) || 450,
      runnerType: form.runnerType.trim(),
      ejectionType: form.ejectionType.trim(),
      coolingCircuits: Number(form.coolingCircuits) || 6,
      compatibleMachines: compatList,
      tonnageRange: form.tonnageRange.trim() || '150T – 250T',
      currentLocation: form.assignedMachineId
        ? `Press - ${form.assignedMachineId}`
        : form.currentLocation.trim() || 'Tool Room',
      assignedMachineId: form.assignedMachineId,
      status: form.assignedMachineId ? 'In Press' : form.status,
      totalShots: Number(form.totalShots) || 0,
      ratedLifeShots: Number(form.ratedLifeShots) || 100000,
      refurbIntervalShots: Number(form.refurbIntervalShots) || 50000,
      shotsSinceRefurb: 0,
      lastServiceDate: today,
      nextServiceDate: today,
      remarks: form.remarks.trim() || 'Newly registered tooling asset.',
    });

    setSuccessMsg(`Mould ${form.id.trim().toUpperCase()} (${form.name.trim()}) registered successfully.`);
    setForm((prev) => ({
      ...prev,
      id: `MLD-SG-${800 + moulds.length + 2}`,
      name: '',
      partNumber: '',
      customer: '',
      dimensions: '',
      weightKg: '',
      remarks: '',
    }));
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
      <form
        onSubmit={handleSubmit}
        className="xl:col-span-2 bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-5 sm:p-6 space-y-6"
      >
        <div className="border-b border-[#edf1f7] pb-4">
          <h2 className="text-lg font-extrabold text-[#0f172a]">Add / Register Mould</h2>
          <p className="text-xs text-[#64748b] mt-0.5">
            Register a new injection mould with cavity specs, steel grade, machine compatibility, and rated shot life.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-[#feeceb] border border-red-200 text-xs font-semibold text-[#b91c1c]">
            {error}
          </div>
        )}

        {successMsg && (
          <div className="p-3.5 rounded-xl bg-[#e8f8ef] border border-emerald-200 text-xs font-semibold text-[#15803d] flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {successMsg}
            </span>
            <button
              type="button"
              onClick={() => navigate('/assets/moulds')}
              className="inline-flex items-center gap-1 font-bold underline cursor-pointer shrink-0"
            >
              View All Moulds <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Section 1: Identity */}
        <div className="space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#475569]">
            1. Mould Identity
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">Mould ID *</label>
              <input
                type="text"
                value={form.id}
                onChange={(e) => setForm({ ...form, id: e.target.value })}
                className={inputCls}
                placeholder="e.g. MLD-SG-808"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Mould Name *
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputCls}
                placeholder="e.g. Rear Door Armrest 2-Cavity"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Part Number *
              </label>
              <input
                type="text"
                value={form.partNumber}
                onChange={(e) => setForm({ ...form, partNumber: e.target.value })}
                className={inputCls}
                placeholder="e.g. PT-8820-RDA"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Customer / OEM
              </label>
              <input
                type="text"
                value={form.customer}
                onChange={(e) => setForm({ ...form, customer: e.target.value })}
                className={inputCls}
                placeholder="e.g. Maruti Suzuki"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Cavity Count
              </label>
              <input
                type="number"
                min="1"
                value={form.cavities}
                onChange={(e) => setForm({ ...form, cavities: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Steel Grade
              </label>
              <select
                value={form.steelGrade}
                onChange={(e) => setForm({ ...form, steelGrade: e.target.value })}
                className={inputCls}
              >
                {STEEL_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Section 2: Tooling Specs */}
        <div className="space-y-3 pt-2 border-t border-[#edf1f7]">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#475569]">
            2. Tooling & Compatibility Specs
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Dimensions (L×W×H)
              </label>
              <input
                type="text"
                value={form.dimensions}
                onChange={(e) => setForm({ ...form, dimensions: e.target.value })}
                className={inputCls}
                placeholder="e.g. 520 × 410 × 340 mm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Weight (kg)
              </label>
              <input
                type="number"
                min="10"
                value={form.weightKg}
                onChange={(e) => setForm({ ...form, weightKg: e.target.value })}
                className={inputCls}
                placeholder="e.g. 540"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Runner System
              </label>
              <input
                type="text"
                value={form.runnerType}
                onChange={(e) => setForm({ ...form, runnerType: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Compatible Machines
              </label>
              <input
                type="text"
                value={form.compatibleMachines}
                onChange={(e) => setForm({ ...form, compatibleMachines: e.target.value })}
                className={inputCls}
                placeholder="e.g. IMM-01, IMM-03"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Tonnage Range
              </label>
              <input
                type="text"
                value={form.tonnageRange}
                onChange={(e) => setForm({ ...form, tonnageRange: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Cooling Circuits
              </label>
              <input
                type="number"
                min="1"
                value={form.coolingCircuits}
                onChange={(e) => setForm({ ...form, coolingCircuits: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
        </div>

        {/* Section 3: Tool Life & Location */}
        <div className="space-y-3 pt-2 border-t border-[#edf1f7]">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#475569]">
            3. Tool Life & Initial Placement
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Rated Tool Life (Shots)
              </label>
              <input
                type="number"
                min="1000"
                value={form.ratedLifeShots}
                onChange={(e) => setForm({ ...form, ratedLifeShots: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Refurb Interval (Shots)
              </label>
              <input
                type="number"
                min="1000"
                value={form.refurbIntervalShots}
                onChange={(e) => setForm({ ...form, refurbIntervalShots: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Initial Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className={inputCls}
              >
                {MOULD_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Assign to Press (Optional)
              </label>
              <select
                value={form.assignedMachineId}
                onChange={(e) => setForm({ ...form, assignedMachineId: e.target.value })}
                className={inputCls}
              >
                <option value="">None (Store in Tool Room)</option>
                {machines
                  .filter((m) => m.id.startsWith('IMM-'))
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id} — {m.name}
                    </option>
                  ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Tool Room Location / Rack
              </label>
              <input
                type="text"
                value={form.currentLocation}
                onChange={(e) => setForm({ ...form, currentLocation: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-[#edf1f7] flex justify-end gap-3">
          <button
            type="button"
            onClick={() => navigate('/assets/moulds')}
            className="px-4 py-2.5 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer"
          >
            Register Mould Asset
          </button>
        </div>
      </form>

      {/* Latest Registered Moulds */}
      <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-5 space-y-4 h-fit">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#eef4ff] text-[#0c1bd6] flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#0f172a]">Latest Registered Moulds</h3>
            <p className="text-[11px] text-[#64748b]">Total fleet: {moulds.length} moulds</p>
          </div>
        </div>

        <div className="space-y-2.5">
          {moulds.slice(0, 6).map((m) => (
            <div
              key={m.id}
              className="p-3 rounded-xl bg-[#f8fafc] border border-[#edf1f7] flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0f172a] truncate">
                  {m.id} · {m.name}
                </p>
                <p className="text-[11px] text-[#64748b] truncate">
                  {m.cavities} Cav · {m.steelGrade} · {m.currentLocation}
                </p>
              </div>
              <StatusBadge status={m.status} className="px-2 py-0.5 text-[10px] shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default AssetMouldRegister;
