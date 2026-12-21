import { useState } from 'react';
import { Wrench, Calendar, AlertTriangle, CheckCircle2, Plus } from 'lucide-react';
import { useAssets } from '../../../context/AssetContext';
import SummaryCard from '../../../components/common/SummaryCard';
import SearchInput from '../../../components/common/SearchInput';
import StatusBadge from '../../../components/common/StatusBadge';
import TablePagination from '../../../components/common/TablePagination';
import Modal from '../../../components/common/Modal';
import { usePagination } from '../../../hooks/usePagination';

const inputCls =
  'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]';

const TABS = ['All', 'Preventive Cleaning', 'Inspection', 'Refurbishment'];

const AssetMouldMaintenance = () => {
  const {
    moulds,
    mouldServiceLogs,
    addMouldServiceLog,
    updateMouldServiceStatus,
  } = useAssets();

  const [activeTab, setActiveTab] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [form, setForm] = useState({
    mouldId: moulds[0]?.id || 'MLD-SG-204',
    category: 'Preventive Cleaning',
    title: '',
    date: new Date().toISOString().slice(0, 10),
    technician: 'Vikram Singh',
    durationHrs: '3.0',
    status: 'Scheduled',
    notes: '',
  });

  const scheduledCount = mouldServiceLogs.filter(
    (l) => l.status === 'Scheduled' || l.status === 'In Progress'
  ).length;
  const refurbCount = mouldServiceLogs.filter(
    (l) => l.category === 'Refurbishment' && l.status !== 'Completed'
  ).length;
  const completedCount = mouldServiceLogs.filter((l) => l.status === 'Completed').length;
  const overdueCount = mouldServiceLogs.filter((l) => l.status === 'Overdue').length;

  const filtered = mouldServiceLogs.filter((l) => {
    const matchesTab = activeTab === 'All' || l.category === activeTab;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      [l.id, l.mouldId, l.mouldName, l.title, l.technician]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    return matchesTab && matchesSearch;
  });

  const pagination = usePagination(filtered, 10, `${activeTab}|${searchQuery}`);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const targetMould = moulds.find((m) => m.id === form.mouldId);
    addMouldServiceLog({
      mouldId: form.mouldId,
      mouldName: targetMould?.name || form.mouldId,
      category: form.category,
      title: form.title.trim(),
      date: form.date,
      technician: form.technician.trim() || 'Technician',
      durationHrs: Number(form.durationHrs) || 2,
      status: form.status,
      notes: form.notes.trim(),
    });
    setIsModalOpen(false);
    setForm((prev) => ({ ...prev, title: '', notes: '' }));
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[#0f172a]">
            Mould Maintenance & Refurbishment
          </h2>
          <p className="text-xs text-[#64748b] mt-0.5">
            Cleaning, ultrasonic cooling flush, dimensional inspection, and cavity refurbishment logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Log Refurb / Cleaning</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SummaryCard
          title="Scheduled / Active"
          value={scheduledCount}
          support="Upcoming cleanings & PMs"
          icon={Calendar}
          iconBg="bg-[#eef4ff] text-[#0c1bd6]"
        />
        <SummaryCard
          title="In Refurbishment"
          value={refurbCount}
          support="Active tool-room rebuilds"
          icon={Wrench}
          iconBg="bg-[#fff4e5] text-[#c2410c]"
        />
        <SummaryCard
          title="Completed Logs"
          value={completedCount}
          support="Verified tooling services"
          icon={CheckCircle2}
          iconBg="bg-[#e8f8ef] text-[#15803d]"
        />
        <SummaryCard
          title="Overdue Audits"
          value={overdueCount}
          support="Pending inspection sign-off"
          icon={AlertTriangle}
          iconBg="bg-[#feeceb] text-[#b91c1c]"
        />
      </div>

      <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#edf1f7] flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-[#f3f6fb] p-1 rounded-xl w-fit">
            {TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === tab
                    ? 'bg-white text-[#0c1bd6] shadow-2xs'
                    : 'text-[#64748b] hover:text-[#0f172a]'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search mould ID, task, or technician..."
            className="w-full md:w-80"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#edf1f7] text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                <th className="py-3.5 px-4">Log ID</th>
                <th className="py-3.5 px-4">Mould</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4">Work Performed / Scope</th>
                <th className="py-3.5 px-4">Date</th>
                <th className="py-3.5 px-4">Technician</th>
                <th className="py-3.5 px-4">Duration</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf1f7] text-xs">
              {pagination.paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-[#64748b]">
                    No mould maintenance records match the current filter.
                  </td>
                </tr>
              ) : (
                pagination.paginatedData.map((item) => (
                  <tr key={item.id} className="hover:bg-[#f8fafc]/80">
                    <td className="py-3.5 px-4 font-bold text-[#0c1bd6] whitespace-nowrap">
                      {item.id}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#0f172a]">{item.mouldId}</div>
                      <div className="text-[11px] text-[#64748b]">{item.mouldName}</div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#334155] whitespace-nowrap">
                      {item.category}
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="font-bold text-[#0f172a]">{item.title}</div>
                      <div className="text-[11px] text-[#64748b] truncate">{item.notes || '—'}</div>
                    </td>
                    <td className="py-3.5 px-4 text-[#334155] whitespace-nowrap">{item.date}</td>
                    <td className="py-3.5 px-4 font-medium text-[#334155]">{item.technician}</td>
                    <td className="py-3.5 px-4 font-semibold text-[#0f172a]">
                      {item.durationHrs} hrs
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={item.status} showDot />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {item.status !== 'Completed' ? (
                        <button
                          type="button"
                          onClick={() => updateMouldServiceStatus(item.id, 'Completed')}
                          className="px-2.5 py-1.5 rounded-lg bg-[#e8f8ef] hover:bg-[#d1fae5] text-[#15803d] font-bold transition-colors cursor-pointer"
                        >
                          Mark Completed
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-[#94a3b8]">Closed</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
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
        title="Log Mould Maintenance / Refurbishment"
        subtitle="Schedule cleaning, inspection, or record refurbishment work"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3.5">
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
              <label className="block text-[11px] font-bold text-[#475569] mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={inputCls}
              >
                <option value="Preventive Cleaning">Preventive Cleaning</option>
                <option value="Inspection">Inspection</option>
                <option value="Refurbishment">Refurbishment</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#475569] mb-1">Task Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className={inputCls}
              placeholder="e.g. Cavity Mirror Polish & Cooling Flush"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">Date</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">Technician</label>
              <input
                type="text"
                value={form.technician}
                onChange={(e) => setForm({ ...form, technician: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">Est. Hours</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                value={form.durationHrs}
                onChange={(e) => setForm({ ...form, durationHrs: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#475569] mb-1">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className={inputCls}
            >
              <option value="Scheduled">Scheduled</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#475569] mb-1">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full p-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-medium text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
              placeholder="Observations, parts replaced, or surface checks..."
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
              Save Log
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AssetMouldMaintenance;
