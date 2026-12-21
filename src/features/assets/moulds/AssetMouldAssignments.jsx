import { useState } from 'react';
import { Repeat, Layers, Cpu, Clock, Plus } from 'lucide-react';
import { useAssets } from '../../../context/AssetContext';
import SummaryCard from '../../../components/common/SummaryCard';
import SearchInput from '../../../components/common/SearchInput';
import StatusBadge from '../../../components/common/StatusBadge';
import TablePagination from '../../../components/common/TablePagination';
import Modal from '../../../components/common/Modal';
import { usePagination } from '../../../hooks/usePagination';

const inputCls =
  'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]';

const AssetMouldAssignments = () => {
  const { moulds, machines, mouldAssignments, assignMouldToMachine } = useAssets();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [form, setForm] = useState({
    mouldId: moulds[0]?.id || 'MLD-SG-204',
    machineId: 'IMM-01',
    setupBy: 'Rohan Sharma',
    setupTimeMins: '40',
    notes: '',
  });

  const mountedCount = moulds.filter((m) => m.status === 'In Press').length;
  const toolRoomCount = moulds.filter((m) => m.status === 'In Tool Room').length;
  const avgSetupMins = mouldAssignments.length
    ? Math.round(
        mouldAssignments.reduce((acc, a) => acc + (Number(a.setupTimeMins) || 0), 0) /
          mouldAssignments.length
      )
    : 0;

  const filtered = mouldAssignments.filter((a) => {
    const matchesStatus = statusFilter === 'All' || a.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      [a.mouldId, a.mouldName, a.machineId, a.machineName, a.setupBy, a.line]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    return matchesStatus && matchesSearch;
  });

  const pagination = usePagination(filtered, 10, `${searchQuery}|${statusFilter}`);

  const handleSubmit = (e) => {
    e.preventDefault();
    const targetMould = moulds.find((m) => m.id === form.mouldId);
    const targetMachine = machines.find((m) => m.id === form.machineId);

    assignMouldToMachine({
      mouldId: form.mouldId,
      mouldName: targetMould?.name || form.mouldId,
      machineId: form.machineId,
      machineName: targetMachine?.name || (form.machineId ? form.machineId : 'Tool Room'),
      line: targetMachine?.line || 'Tool Room',
      setupBy: form.setupBy.trim() || 'Technician',
      setupTimeMins: form.setupTimeMins,
      notes: form.notes.trim() || 'Mould setup / changeover logged.',
    });
    setIsModalOpen(false);
    setForm((prev) => ({ ...prev, notes: '' }));
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[#0f172a]">
            Mould Assignments & Mounting History
          </h2>
          <p className="text-xs text-[#64748b] mt-0.5">
            Track current press assignments, SMED changeover times, and historical mounting logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Mount / Changeover Mould</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SummaryCard
          title="Mounted in Press"
          value={mountedCount}
          support="Active moulds on lines"
          icon={Cpu}
          iconBg="bg-[#e8f8ef] text-[#15803d]"
        />
        <SummaryCard
          title="Standby in Tool Room"
          value={toolRoomCount}
          support="Ready for changeover"
          icon={Layers}
          iconBg="bg-[#eef4ff] text-[#0c1bd6]"
        />
        <SummaryCard
          title="Changeover Events"
          value={mouldAssignments.length}
          support="Recorded setup history"
          icon={Repeat}
          iconBg="bg-[#eef4ff] text-[#0c1bd6]"
        />
        <SummaryCard
          title="Avg Setup Time"
          value={`${avgSetupMins} min`}
          support="Mean changeover duration"
          icon={Clock}
          iconBg="bg-[#fff4e5] text-[#c2410c]"
        />
      </div>

      <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#edf1f7] flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search mould, press ID, line, or technician..."
            className="w-full sm:w-80"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
          >
            <option value="All">All States</option>
            <option value="Mounted">Mounted</option>
            <option value="Unmounted">Unmounted</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#edf1f7] text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                <th className="py-3.5 px-4">Mould</th>
                <th className="py-3.5 px-4">Assigned Press</th>
                <th className="py-3.5 px-4">Production Line</th>
                <th className="py-3.5 px-4">Setup By & Time</th>
                <th className="py-3.5 px-4">Mounted At</th>
                <th className="py-3.5 px-4">Notes</th>
                <th className="py-3.5 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf1f7] text-xs">
              {pagination.paginatedData.map((a) => (
                <tr key={a.id} className="hover:bg-[#f8fafc]/80">
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-[#0c1bd6]">{a.mouldId}</div>
                    <div className="text-[11px] font-semibold text-[#0f172a]">{a.mouldName}</div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-[#0f172a]">{a.machineId}</div>
                    <div className="text-[11px] text-[#64748b]">{a.machineName}</div>
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-[#334155]">{a.line}</td>
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-[#0f172a]">{a.setupBy}</div>
                    <div className="text-[11px] text-[#64748b]">{a.setupTimeMins} mins</div>
                  </td>
                  <td className="py-3.5 px-4 text-[#334155] whitespace-nowrap">{a.mountedAt}</td>
                  <td className="py-3.5 px-4 text-[#475569] max-w-xs truncate">{a.notes || '—'}</td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={a.status} showDot />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          totalItems={pagination.totalItems}
          pageSize={pagination.pageSize}
          onPageChange={pagination.setCurrentPage}
        />
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Mount / Changeover Mould"
        subtitle="Assign a mould to an injection press or unmount back to Tool Room"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block text-[11px] font-bold text-[#475569] mb-1">Mould</label>
            <select
              value={form.mouldId}
              onChange={(e) => setForm({ ...form, mouldId: e.target.value })}
              className={inputCls}
            >
              {moulds.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} — {m.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#475569] mb-1">
              Target Machine / Press
            </label>
            <select
              value={form.machineId}
              onChange={(e) => setForm({ ...form, machineId: e.target.value })}
              className={inputCls}
            >
              <option value="">Unmount (Return to Tool Room)</option>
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
              <label className="block text-[11px] font-bold text-[#475569] mb-1">Setup By</label>
              <input
                type="text"
                value={form.setupBy}
                onChange={(e) => setForm({ ...form, setupBy: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Setup Time (mins)
              </label>
              <input
                type="number"
                min="5"
                value={form.setupTimeMins}
                onChange={(e) => setForm({ ...form, setupTimeMins: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#475569] mb-1">Notes</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={inputCls}
              placeholder="e.g. Dry cycle & water manifold pressure verified"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-[#f1f5f9] text-[#334155] font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#0c1bd6] text-white font-bold cursor-pointer"
            >
              Confirm Changeover
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AssetMouldAssignments;
