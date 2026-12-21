import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Layers, CheckCircle2, Wrench, AlertTriangle, Plus, Eye, ArrowUpRight } from 'lucide-react';
import { useAssets } from '../../../context/AssetContext';
import SummaryCard from '../../../components/common/SummaryCard';
import SearchInput from '../../../components/common/SearchInput';
import StatusBadge from '../../../components/common/StatusBadge';
import TablePagination from '../../../components/common/TablePagination';
import Modal from '../../../components/common/Modal';
import { usePagination } from '../../../hooks/usePagination';
import { MOULD_STATUSES, STEEL_GRADES } from '../assetData';

const AssetMouldList = () => {
  const navigate = useNavigate();
  const { moulds } = useAssets();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [steelFilter, setSteelFilter] = useState('All');
  const [cavityFilter, setCavityFilter] = useState('All');
  const [selectedMould, setSelectedMould] = useState(null);

  const inPressCount = moulds.filter((m) => m.status === 'In Press').length;
  const inToolRoomCount = moulds.filter((m) => m.status === 'In Tool Room').length;
  const alertCount = moulds.filter(
    (m) =>
      m.status === 'Under Maintenance' ||
      m.shotsSinceRefurb / m.refurbIntervalShots >= 0.85 ||
      m.totalShots / m.ratedLifeShots >= 0.85
  ).length;

  const filtered = moulds.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      [m.id, m.name, m.partNumber, m.customer, m.currentLocation, ...(m.compatibleMachines || [])]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    const matchesStatus = statusFilter === 'All' || m.status === statusFilter;
    const matchesSteel = steelFilter === 'All' || m.steelGrade === steelFilter;
    const matchesCavity =
      cavityFilter === 'All' ||
      (cavityFilter === '1-2' && m.cavities <= 2) ||
      (cavityFilter === '4-8' && m.cavities >= 4 && m.cavities <= 8) ||
      (cavityFilter === '16+' && m.cavities >= 16);
    return matchesSearch && matchesStatus && matchesSteel && matchesCavity;
  });

  const pagination = usePagination(
    filtered,
    10,
    `${searchQuery}|${statusFilter}|${steelFilter}|${cavityFilter}`
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
        <div>
          <h2 className="text-lg font-extrabold text-[#0f172a]">All Moulds & Tooling</h2>
          <p className="text-xs text-[#64748b] mt-0.5">
            Complete mould register with cavity configuration, machine compatibility, and tool life status.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/assets/moulds/register')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] transition-all cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Register Mould</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SummaryCard
          title="Total Moulds"
          value={moulds.length}
          support="Registered tooling assets"
          icon={Layers}
          iconBg="bg-[#eef4ff] text-[#0c1bd6]"
        />
        <SummaryCard
          title="In Press"
          value={inPressCount}
          support="Currently mounted & running"
          icon={CheckCircle2}
          iconBg="bg-[#e8f8ef] text-[#15803d]"
        />
        <SummaryCard
          title="In Tool Room"
          value={inToolRoomCount}
          support="Staged & production ready"
          icon={Wrench}
          iconBg="bg-[#eef4ff] text-[#0c1bd6]"
        />
        <SummaryCard
          title="Refurb / Wear Alerts"
          value={alertCount}
          support="Under PM or ≥85% shot threshold"
          icon={AlertTriangle}
          iconBg="bg-[#fff4e5] text-[#c2410c]"
        />
      </div>

      <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#edf1f7] flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search mould ID, name, part #, customer, or machine..."
            className="w-full lg:w-80"
          />

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={cavityFilter}
              onChange={(e) => setCavityFilter(e.target.value)}
              className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
            >
              <option value="All">All Cavities</option>
              <option value="1-2">1–2 Cavities</option>
              <option value="4-8">4–8 Cavities</option>
              <option value="16+">16+ Cavities</option>
            </select>

            <select
              value={steelFilter}
              onChange={(e) => setSteelFilter(e.target.value)}
              className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
            >
              <option value="All">All Steel Grades</option>
              {STEEL_GRADES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
            >
              <option value="All">All Statuses</option>
              {MOULD_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#edf1f7] text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                <th className="py-3.5 px-4">Mould ID</th>
                <th className="py-3.5 px-4">Mould Name & Part #</th>
                <th className="py-3.5 px-4">Cavities / Steel</th>
                <th className="py-3.5 px-4">Compatibility</th>
                <th className="py-3.5 px-4">Location</th>
                <th className="py-3.5 px-4">Tool Life</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf1f7] text-xs">
              {pagination.paginatedData.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#64748b]">
                    No moulds match the current filters.
                  </td>
                </tr>
              ) : (
                pagination.paginatedData.map((m) => {
                  const lifePct = Math.min(
                    100,
                    Math.round((m.totalShots / (m.ratedLifeShots || 100000)) * 100)
                  );
                  return (
                    <tr key={m.id} className="hover:bg-[#f8fafc]/80 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-[#0c1bd6] whitespace-nowrap">
                        {m.id}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-[#0f172a]">{m.name}</div>
                        <div className="text-[11px] text-[#64748b]">
                          {m.partNumber} · {m.customer}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-[#0f172a]">{m.cavities} Cav</div>
                        <div className="text-[11px] text-[#64748b]">{m.steelGrade}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#334155]">
                          {(m.compatibleMachines || []).join(', ') || '—'}
                        </div>
                        <div className="text-[11px] text-[#64748b]">{m.tonnageRange}</div>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#334155]">
                        {m.currentLocation}
                      </td>
                      <td className="py-3.5 px-4 min-w-[120px]">
                        <div className="flex justify-between text-[11px] font-bold mb-1">
                          <span className="text-[#0f172a]">
                            {m.totalShots.toLocaleString()}
                          </span>
                          <span className="text-[#64748b]">{lifePct}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#e2e8f0] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              lifePct >= 90
                                ? 'bg-[#dc2626]'
                                : lifePct >= 75
                                ? 'bg-[#ea580c]'
                                : 'bg-[#0c1bd6]'
                            }`}
                            style={{ width: `${lifePct}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={m.status} showDot />
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedMould(m)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#f3f6fb] hover:bg-[#e2e8f0] text-[#334155] font-semibold transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Quick View</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(`/assets/moulds/specs?id=${m.id}`)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#eef4ff] hover:bg-[#dbeafe] text-[#0c1bd6] font-semibold transition-colors cursor-pointer"
                          >
                            <span>Specs</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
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
        isOpen={Boolean(selectedMould)}
        onClose={() => setSelectedMould(null)}
        title={selectedMould ? `${selectedMould.id} — ${selectedMould.name}` : ''}
        subtitle={
          selectedMould
            ? `Part: ${selectedMould.partNumber} · Customer: ${selectedMould.customer}`
            : ''
        }
        maxWidth="max-w-xl"
        footer={
          <button
            type="button"
            onClick={() => setSelectedMould(null)}
            className="px-4 py-2 rounded-xl bg-[#0c1bd6] text-white text-xs font-bold cursor-pointer"
          >
            Close
          </button>
        }
      >
        {selectedMould && (
          <div className="p-6 space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3.5">
              {[
                ['Cavities', `${selectedMould.cavities} Cavities`],
                ['Steel Grade', selectedMould.steelGrade],
                ['Dimensions', selectedMould.dimensions],
                ['Weight', `${selectedMould.weightKg} kg`],
                ['Runner System', selectedMould.runnerType],
                ['Compatible Machines', (selectedMould.compatibleMachines || []).join(', ')],
                ['Total Shots', `${selectedMould.totalShots.toLocaleString()} / ${selectedMould.ratedLifeShots.toLocaleString()}`],
                ['Next Service Date', selectedMould.nextServiceDate],
              ].map(([label, val]) => (
                <div key={label} className="bg-[#f8fafc] rounded-xl p-3 border border-[#edf1f7]">
                  <p className="text-[11px] font-semibold text-[#64748b]">{label}</p>
                  <p className="text-sm font-bold text-[#0f172a] mt-0.5">{val}</p>
                </div>
              ))}
            </div>
            {selectedMould.remarks && (
              <div className="p-3 rounded-xl bg-[#eef4ff]/60 border border-[#0c1bd6]/20 text-[#334155]">
                <span className="font-bold text-[#0f172a]">Remarks: </span>
                {selectedMould.remarks}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AssetMouldList;
