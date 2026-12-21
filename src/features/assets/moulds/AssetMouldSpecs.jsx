import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Layers, Edit3, Ruler, Shield, Cpu } from 'lucide-react';
import { useAssets } from '../../../context/AssetContext';
import SearchInput from '../../../components/common/SearchInput';
import StatusBadge from '../../../components/common/StatusBadge';
import Modal from '../../../components/common/Modal';
import { STEEL_GRADES } from '../assetData';

const inputCls =
  'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]';

const AssetMouldSpecs = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { moulds, updateMould } = useAssets();

  const [searchQuery, setSearchQuery] = useState('');
  const selectedId = searchParams.get('id') || moulds[0]?.id || 'MLD-SG-204';
  const selectedMould = moulds.find((m) => m.id === selectedId) || moulds[0];

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({});

  const filteredList = moulds.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    return (
      !q ||
      m.id.toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q) ||
      (m.steelGrade || '').toLowerCase().includes(q)
    );
  });

  const openEditModal = () => {
    if (!selectedMould) return;
    setEditForm({
      dimensions: selectedMould.dimensions || '',
      weightKg: selectedMould.weightKg || '',
      cavities: selectedMould.cavities || 1,
      steelGrade: selectedMould.steelGrade || STEEL_GRADES[0],
      runnerType: selectedMould.runnerType || '',
      ejectionType: selectedMould.ejectionType || '',
      coolingCircuits: selectedMould.coolingCircuits || 6,
      tonnageRange: selectedMould.tonnageRange || '',
      compatibleMachines: (selectedMould.compatibleMachines || []).join(', '),
    });
    setIsEditOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!selectedMould) return;
    updateMould(selectedMould.id, {
      dimensions: editForm.dimensions,
      weightKg: Number(editForm.weightKg) || selectedMould.weightKg,
      cavities: Number(editForm.cavities) || selectedMould.cavities,
      steelGrade: editForm.steelGrade,
      runnerType: editForm.runnerType,
      ejectionType: editForm.ejectionType,
      coolingCircuits: Number(editForm.coolingCircuits) || selectedMould.coolingCircuits,
      tonnageRange: editForm.tonnageRange,
      compatibleMachines: String(editForm.compatibleMachines || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setIsEditOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[#0f172a]">
            Mould Specs & Tooling Details
          </h2>
          <p className="text-xs text-[#64748b] mt-0.5">
            Envelope dimensions, cavity layout, steel grades, runner/cooling design, and compatible presses.
          </p>
        </div>
        {selectedMould && (
          <button
            type="button"
            onClick={openEditModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer shrink-0"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit Tooling Specs</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Mould Selector */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-4 space-y-3">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Filter moulds..."
          />
          <div className="max-h-[520px] overflow-y-auto space-y-1.5 pr-1">
            {filteredList.map((m) => {
              const active = selectedMould?.id === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSearchParams({ id: m.id })}
                  className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#eef4ff] border-[#0c1bd6]/40'
                      : 'bg-[#f8fafc] border-[#edf1f7] hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#0c1bd6]">{m.id}</span>
                    <StatusBadge status={m.status} className="px-2 py-0.5 text-[10px]" />
                  </div>
                  <p className="text-xs font-bold text-[#0f172a] mt-1 truncate">{m.name}</p>
                  <p className="text-[11px] text-[#64748b] truncate">
                    {m.cavities} Cavities · {m.steelGrade}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Mould Spec Sheet */}
        {selectedMould && (
          <div className="lg:col-span-8 space-y-5">
            <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#edf1f7]">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#eef4ff] text-[#0c1bd6] flex items-center justify-center">
                    <Layers className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-[#0f172a]">
                      {selectedMould.id} — {selectedMould.name}
                    </h3>
                    <p className="text-xs text-[#64748b]">
                      Part: {selectedMould.partNumber} · Customer: {selectedMould.customer}
                    </p>
                  </div>
                </div>
                <StatusBadge status={selectedMould.status} showDot />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 mt-4">
                {[
                  ['Dimensions (L×W×H)', selectedMould.dimensions, Ruler],
                  ['Core / Cavity Steel', selectedMould.steelGrade, Shield],
                  ['Compatible Tonnage', selectedMould.tonnageRange, Cpu],
                ].map(([label, value, Icon]) => (
                  <div
                    key={label}
                    className="p-3.5 rounded-xl bg-[#f8fafc] border border-[#edf1f7] flex items-center gap-3"
                  >
                    <div className="w-9 h-9 rounded-xl bg-white border border-[#edf1f7] text-[#0c1bd6] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#64748b] truncate">{label}</p>
                      <p className="text-sm font-extrabold text-[#0f172a] truncate">{value}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 mt-4 text-xs">
                {[
                  ['Cavity Count', `${selectedMould.cavities} Cavities`],
                  ['Total Weight', `${selectedMould.weightKg} kg`],
                  ['Runner System', selectedMould.runnerType],
                  ['Ejection Mechanism', selectedMould.ejectionType],
                  ['Cooling Circuits', `${selectedMould.coolingCircuits} Circuits`],
                  ['Compatible Presses', (selectedMould.compatibleMachines || []).join(', ') || '—'],
                  ['Current Location', selectedMould.currentLocation],
                  ['Rated Tool Life', `${selectedMould.ratedLifeShots.toLocaleString()} shots`],
                  ['Refurb Interval', `${selectedMould.refurbIntervalShots.toLocaleString()} shots`],
                ].map(([k, v]) => (
                  <div key={k} className="p-3 rounded-xl border border-[#edf1f7]">
                    <p className="text-[11px] font-semibold text-[#64748b]">{k}</p>
                    <p className="text-xs font-bold text-[#0f172a] mt-0.5">{v}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      <Modal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        title={`Edit Tooling Specs — ${selectedMould?.id || ''}`}
        subtitle="Update mould dimensions, steel grade, and compatible machines"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSave} className="p-6 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">Dimensions</label>
              <input
                type="text"
                value={editForm.dimensions || ''}
                onChange={(e) => setEditForm({ ...editForm, dimensions: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">Weight (kg)</label>
              <input
                type="number"
                value={editForm.weightKg || ''}
                onChange={(e) => setEditForm({ ...editForm, weightKg: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">Cavities</label>
              <input
                type="number"
                min="1"
                value={editForm.cavities || ''}
                onChange={(e) => setEditForm({ ...editForm, cavities: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">Steel Grade</label>
              <select
                value={editForm.steelGrade || STEEL_GRADES[0]}
                onChange={(e) => setEditForm({ ...editForm, steelGrade: e.target.value })}
                className={inputCls}
              >
                {STEEL_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">Runner System</label>
              <input
                type="text"
                value={editForm.runnerType || ''}
                onChange={(e) => setEditForm({ ...editForm, runnerType: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">Tonnage Range</label>
              <input
                type="text"
                value={editForm.tonnageRange || ''}
                onChange={(e) => setEditForm({ ...editForm, tonnageRange: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="col-span-2">
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Compatible Machines (comma separated)
              </label>
              <input
                type="text"
                value={editForm.compatibleMachines || ''}
                onChange={(e) => setEditForm({ ...editForm, compatibleMachines: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setIsEditOpen(false)}
              className="px-4 py-2 rounded-xl bg-[#f1f5f9] text-[#334155] font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#0c1bd6] text-white font-bold cursor-pointer"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AssetMouldSpecs;
