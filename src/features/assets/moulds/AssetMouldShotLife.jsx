import { useState } from 'react';
import { Gauge, AlertTriangle, CheckCircle2, Activity, Plus } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useAssets } from '../../../context/AssetContext';
import SummaryCard from '../../../components/common/SummaryCard';
import SearchInput from '../../../components/common/SearchInput';
import StatusBadge from '../../../components/common/StatusBadge';
import TablePagination from '../../../components/common/TablePagination';
import Modal from '../../../components/common/Modal';
import { usePagination } from '../../../hooks/usePagination';

const inputCls =
  'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]';

const getWearStatus = (m) => {
  const lifeRatio = m.totalShots / (m.ratedLifeShots || 100000);
  const refurbRatio = m.shotsSinceRefurb / (m.refurbIntervalShots || 50000);
  if (lifeRatio >= 0.9 || refurbRatio >= 0.95) return 'Critical';
  if (lifeRatio >= 0.75 || refurbRatio >= 0.8) return 'Warning';
  return 'Healthy';
};

const AssetMouldShotLife = () => {
  const { moulds, logMouldShots } = useAssets();

  const [searchQuery, setSearchQuery] = useState('');
  const [wearFilter, setWearFilter] = useState('All');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [form, setForm] = useState({
    mouldId: moulds[0]?.id || 'MLD-SG-204',
    addedShots: '1200',
  });

  const totalFleetShots = moulds.reduce((acc, m) => acc + (m.totalShots || 0), 0);
  const criticalCount = moulds.filter((m) => getWearStatus(m) === 'Critical').length;
  const warningCount = moulds.filter((m) => getWearStatus(m) === 'Warning').length;
  const avgRemainingPct = moulds.length
    ? Math.round(
        moulds.reduce(
          (acc, m) =>
            acc + Math.max(0, 100 - (m.totalShots / (m.ratedLifeShots || 100000)) * 100),
          0
        ) / moulds.length
      )
    : 0;

  const filtered = moulds.filter((m) => {
    const wear = getWearStatus(m);
    const matchesWear = wearFilter === 'All' || wear === wearFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      [m.id, m.name, m.partNumber]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    return matchesWear && matchesSearch;
  });

  const pagination = usePagination(filtered, 10, `${searchQuery}|${wearFilter}`);

  const chartData = moulds.map((m) => ({
    name: m.id.replace('MLD-SG-', '#'),
    Used: Math.round((m.totalShots || 0) / 1000),
    Remaining: Math.max(0, Math.round(((m.ratedLifeShots || 100000) - (m.totalShots || 0)) / 1000)),
  }));

  const handleSubmit = (e) => {
    e.preventDefault();
    logMouldShots(form.mouldId, form.addedShots);
    setIsModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-[#0f172a]">Shot Count & Tool Life</h2>
          <p className="text-xs text-[#64748b] mt-0.5">
            Cumulative shot tracking, remaining tool life, and preventive refurb wear alerts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Log Shot Count</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SummaryCard
          title="Total Fleet Shots"
          value={totalFleetShots.toLocaleString()}
          support="Cumulative production cycles"
          icon={Activity}
          iconBg="bg-[#eef4ff] text-[#0c1bd6]"
        />
        <SummaryCard
          title="Avg Remaining Life"
          value={`${avgRemainingPct}%`}
          support="Across all registered moulds"
          icon={Gauge}
          iconBg="bg-[#e8f8ef] text-[#15803d]"
        />
        <SummaryCard
          title="Wear Warnings"
          value={warningCount}
          support="≥75% life or ≥80% refurb cycle"
          icon={CheckCircle2}
          iconBg="bg-[#fff4e5] text-[#c2410c]"
        />
        <SummaryCard
          title="Critical Alerts"
          value={criticalCount}
          support="Immediate refurb / overhaul due"
          icon={AlertTriangle}
          iconBg="bg-[#feeceb] text-[#b91c1c]"
        />
      </div>

      {/* Chart */}
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
        <h3 className="text-sm font-extrabold text-[#0f172a] mb-4">
          Used vs Remaining Tool Life (in thousands of shots)
        </h3>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#edf1f7" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip />
              <Bar dataKey="Used" stackId="a" fill="#0c1bd6" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Remaining" stackId="a" fill="#cbd5e1" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#edf1f7] flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search mould ID, name, or part number..."
            className="w-full sm:w-80"
          />
          <select
            value={wearFilter}
            onChange={(e) => setWearFilter(e.target.value)}
            className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
          >
            <option value="All">All Wear States</option>
            <option value="Healthy">Healthy</option>
            <option value="Warning">Warning</option>
            <option value="Critical">Critical</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#edf1f7] text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                <th className="py-3.5 px-4">Mould ID</th>
                <th className="py-3.5 px-4">Mould Name</th>
                <th className="py-3.5 px-4">Total Shots</th>
                <th className="py-3.5 px-4">Remaining Life</th>
                <th className="py-3.5 px-4">Since Last Refurb</th>
                <th className="py-3.5 px-4">Life Utilization</th>
                <th className="py-3.5 px-4">Wear Alert</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf1f7] text-xs">
              {pagination.paginatedData.map((m) => {
                const remaining = Math.max(0, (m.ratedLifeShots || 100000) - (m.totalShots || 0));
                const pct = Math.min(
                  100,
                  Math.round(((m.totalShots || 0) / (m.ratedLifeShots || 100000)) * 100)
                );
                const wear = getWearStatus(m);
                return (
                  <tr key={m.id} className="hover:bg-[#f8fafc]/80">
                    <td className="py-3.5 px-4 font-bold text-[#0c1bd6] whitespace-nowrap">
                      {m.id}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#0f172a]">{m.name}</div>
                      <div className="text-[11px] text-[#64748b]">{m.partNumber}</div>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#0f172a]">
                      {m.totalShots.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#334155]">
                      {remaining.toLocaleString()} shots
                    </td>
                    <td className="py-3.5 px-4 text-[#475569]">
                      {m.shotsSinceRefurb.toLocaleString()} /{' '}
                      {m.refurbIntervalShots.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 min-w-[140px]">
                      <div className="flex justify-between text-[11px] font-bold mb-1">
                        <span>{pct}%</span>
                        <span className="text-[#64748b]">
                          {m.ratedLifeShots.toLocaleString()} max
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#e2e8f0] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            wear === 'Critical'
                              ? 'bg-[#dc2626]'
                              : wear === 'Warning'
                              ? 'bg-[#ea580c]'
                              : 'bg-[#16a34a]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={wear} showDot />
                    </td>
                  </tr>
                );
              })}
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
        title="Log Mould Shot Count"
        subtitle="Add shift production cycles to cumulative tool life"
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
              Shots Produced *
            </label>
            <input
              type="number"
              min="1"
              required
              value={form.addedShots}
              onChange={(e) => setForm({ ...form, addedShots: e.target.value })}
              className={inputCls}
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
              Update Shot Count
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default AssetMouldShotLife;
