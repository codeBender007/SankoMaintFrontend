// import { useState } from 'react';
// import { useNavigate } from 'react-router-dom';
// import { Cpu, Activity, AlertTriangle, CheckCircle2, Plus, Eye, ArrowUpRight } from 'lucide-react';
// import { useAssets } from '../../../context/AssetContext';
// import SummaryCard from '../../../components/common/SummaryCard';
// import SearchInput from '../../../components/common/SearchInput';
// import StatusBadge from '../../../components/common/StatusBadge';
// import TablePagination from '../../../components/common/TablePagination';
// import Modal from '../../../components/common/Modal';
// import { usePagination } from '../../../hooks/usePagination';
// import { EQUIPMENT_TYPES, MACHINE_STATUSES } from '../../machines/machineService';
// import { PRODUCTION_LINES } from '../assetData';

// const AssetMachineList = () => {
//   const navigate = useNavigate();
//   const { machines, machineSpecsExtras } = useAssets();

//   const [searchQuery, setSearchQuery] = useState('');
//   const [statusFilter, setStatusFilter] = useState('All');
//   const [typeFilter, setTypeFilter] = useState('All');
//   const [lineFilter, setLineFilter] = useState('All');
//   const [selectedMachine, setSelectedMachine] = useState(null);

//   const runningCount = machines.filter((m) => m.status === 'Running').length;
//   const issueCount = machines.filter(
//     (m) => m.status === 'Under Breakdown' || m.status === 'Under Scheduled PM'
//   ).length;
//   const avgUptime = machines.length
//     ? (
//         machines.reduce((acc, m) => acc + (parseFloat(m.uptime) || 90), 0) /
//         machines.length
//       ).toFixed(1)
//     : '0.0';

//   const filtered = machines.filter((m) => {
//     const q = searchQuery.trim().toLowerCase();
//     const matchesSearch =
//       !q ||
//       [m.id, m.name, m.make, m.model, m.serialNo, m.line]
//         .filter(Boolean)
//         .some((v) => String(v).toLowerCase().includes(q));
//     const matchesStatus = statusFilter === 'All' || m.status === statusFilter;
//     const matchesType = typeFilter === 'All' || m.equipmentType === typeFilter;
//     const matchesLine = lineFilter === 'All' || m.line === lineFilter;
//     return matchesSearch && matchesStatus && matchesType && matchesLine;
//   });

//   const pagination = usePagination(
//     filtered,
//     10,
//     `${searchQuery}|${statusFilter}|${typeFilter}|${lineFilter}`
//   );

//   return (
//     <div className="space-y-5">
//       {/* Header */}
//       <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
//         <div>
//           <h2 className="text-lg font-extrabold text-[#0f172a]">All Machines & Equipment</h2>
//           <p className="text-xs text-[#64748b] mt-0.5">
//             Centralized asset register across injection presses, twin loaders, and hot air dryers.
//           </p>
//         </div>
//         <button
//           type="button"
//           onClick={() => navigate('/assets/machines?tab=register')}
//           className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] transition-all cursor-pointer shrink-0"
//         >
//           <Plus className="w-4 h-4" />
//           <span>Register Machine</span>
//         </button>
//       </div>

//       {/* KPI Cards */}
//       <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
//         <SummaryCard
//           title="Total Machines"
//           value={machines.length}
//           support="Registered plant assets"
//           icon={Cpu}
//           iconBg="bg-[#eef4ff] text-[#0c1bd6]"
//         />
//         <SummaryCard
//           title="Running"
//           value={runningCount}
//           support="Active in production"
//           icon={Activity}
//           iconBg="bg-[#e8f8ef] text-[#15803d]"
//         />
//         <SummaryCard
//           title="PM / Breakdown"
//           value={issueCount}
//           support="Requires attention"
//           icon={AlertTriangle}
//           iconBg="bg-[#fff4e5] text-[#c2410c]"
//         />
//         <SummaryCard
//           title="Avg Availability"
//           value={`${avgUptime}%`}
//           support="Fleet uptime average"
//           icon={CheckCircle2}
//           iconBg="bg-[#eef4ff] text-[#0c1bd6]"
//         />
//       </div>

//       {/* Filters & Table */}
//       <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
//         <div className="p-4 sm:p-5 border-b border-[#edf1f7] flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
//           <SearchInput
//             value={searchQuery}
//             onChange={setSearchQuery}
//             placeholder="Search by ID, name, make, model, or serial..."
//             className="w-full lg:w-80"
//           />

//           <div className="flex flex-wrap items-center gap-2.5">
//             <select
//               value={typeFilter}
//               onChange={(e) => setTypeFilter(e.target.value)}
//               className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
//             >
//               <option value="All">All Equipment Types</option>
//               {EQUIPMENT_TYPES.map((t) => (
//                 <option key={t} value={t}>
//                   {t}
//                 </option>
//               ))}
//             </select>

//             <select
//               value={lineFilter}
//               onChange={(e) => setLineFilter(e.target.value)}
//               className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
//             >
//               <option value="All">All Production Lines</option>
//               {PRODUCTION_LINES.map((l) => (
//                 <option key={l} value={l}>
//                   {l}
//                 </option>
//               ))}
//             </select>

//             <select
//               value={statusFilter}
//               onChange={(e) => setStatusFilter(e.target.value)}
//               className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
//             >
//               <option value="All">All Statuses</option>
//               {MACHINE_STATUSES.map((s) => (
//                 <option key={s} value={s}>
//                   {s}
//                 </option>
//               ))}
//             </select>
//           </div>
//         </div>

//         <div className="overflow-x-auto">
//           <table className="w-full text-left border-collapse">
//             <thead>
//               <tr className="bg-[#f8fafc] border-b border-[#edf1f7] text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
//                 <th className="py-3.5 px-4">Asset ID</th>
//                 <th className="py-3.5 px-4">Machine Name</th>
//                 <th className="py-3.5 px-4">Equipment Type</th>
//                 <th className="py-3.5 px-4">Line / Zone</th>
//                 <th className="py-3.5 px-4">Tonnage / Load</th>
//                 <th className="py-3.5 px-4">Uptime</th>
//                 <th className="py-3.5 px-4">Status</th>
//                 <th className="py-3.5 px-4 text-right">Actions</th>
//               </tr>
//             </thead>
//             <tbody className="divide-y divide-[#edf1f7] text-xs">
//               {pagination.paginatedData.length === 0 ? (
//                 <tr>
//                   <td colSpan={8} className="py-10 text-center text-[#64748b]">
//                     No machines match the current filters.
//                   </td>
//                 </tr>
//               ) : (
//                 pagination.paginatedData.map((m) => {
//                   const extras = machineSpecsExtras[m.id] || {};
//                   return (
//                     <tr key={m.id} className="hover:bg-[#f8fafc]/80 transition-colors">
//                       <td className="py-3.5 px-4 font-bold text-[#0c1bd6] whitespace-nowrap">
//                         {m.id}
//                       </td>
//                       <td className="py-3.5 px-4">
//                         <div className="font-bold text-[#0f172a]">{m.name}</div>
//                         <div className="text-[11px] text-[#64748b]">
//                           {m.make} {m.model} · {m.serialNo || '—'}
//                         </div>
//                       </td>
//                       <td className="py-3.5 px-4 text-[#334155] font-medium">
//                         {m.equipmentType}
//                       </td>
//                       <td className="py-3.5 px-4">
//                         <div className="font-semibold text-[#0f172a]">{m.line || '—'}</div>
//                         <div className="text-[11px] text-[#64748b]">{extras.zone || 'Main Floor'}</div>
//                       </td>
//                       <td className="py-3.5 px-4 font-semibold text-[#334155]">
//                         {extras.tonnage && extras.tonnage !== '—'
//                           ? `${extras.tonnage} / ${m.maxLoad || '—'}`
//                           : m.maxLoad || '—'}
//                       </td>
//                       <td className="py-3.5 px-4 font-bold text-[#0f172a]">{m.uptime || '—'}</td>
//                       <td className="py-3.5 px-4">
//                         <StatusBadge status={m.status} showDot />
//                       </td>
//                       <td className="py-3.5 px-4 text-right whitespace-nowrap">
//                         <div className="inline-flex items-center gap-1.5">
//                           <button
//                             type="button"
//                             onClick={() => setSelectedMachine(m)}
//                             className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#f3f6fb] hover:bg-[#e2e8f0] text-[#334155] font-semibold transition-colors cursor-pointer"
//                           >
//                             <Eye className="w-3.5 h-3.5" />
//                             <span>Quick View</span>
//                           </button>
//                           <button
//                             type="button"
//                             onClick={() => navigate(`/assets/machines?tab=specs&id=${m.id}`)}
//                             className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#eef4ff] hover:bg-[#dbeafe] text-[#0c1bd6] font-semibold transition-colors cursor-pointer"
//                           >
//                             <span>Specs</span>
//                             <ArrowUpRight className="w-3.5 h-3.5" />
//                           </button>
//                         </div>
//                       </td>
//                     </tr>
//                   );
//                 })
//               )}
//             </tbody>
//           </table>
//         </div>

//         <TablePagination
//           currentPage={pagination.currentPage}
//           totalPages={pagination.totalPages}
//           totalItems={pagination.totalItems}
//           pageSize={pagination.pageSize}
//           onPageChange={pagination.setCurrentPage}
//         />
//       </div>

//       {/* Quick View Modal */}
//       <Modal
//         isOpen={Boolean(selectedMachine)}
//         onClose={() => setSelectedMachine(null)}
//         title={selectedMachine ? `${selectedMachine.id} — ${selectedMachine.name}` : ''}
//         subtitle={selectedMachine ? `${selectedMachine.equipmentType} · ${selectedMachine.line || ''}` : ''}
//         maxWidth="max-w-xl"
//         footer={
//           <button
//             type="button"
//             onClick={() => setSelectedMachine(null)}
//             className="px-4 py-2 rounded-xl bg-[#0c1bd6] text-white text-xs font-bold cursor-pointer"
//           >
//             Close
//           </button>
//         }
//       >
//         {selectedMachine && (
//           <div className="p-6 grid grid-cols-2 gap-4 text-xs">
//             {[
//               ['Make / Model', `${selectedMachine.make || '—'} / ${selectedMachine.model || '—'}`],
//               ['Serial No', selectedMachine.serialNo || '—'],
//               ['Year / Installed', `${selectedMachine.yearOfManufacture || '—'} · ${selectedMachine.installationDate || '—'}`],
//               ['Max Connected Load', selectedMachine.maxLoad || '—'],
//               ['Running Hours', selectedMachine.runningHours || '—'],
//               ['Last Maintenance', selectedMachine.lastMaintenance || '—'],
//               ['Tonnage / Clamping', machineSpecsExtras[selectedMachine.id]?.clampingForce || '—'],
//               ['OEE Score', machineSpecsExtras[selectedMachine.id]?.oee || '—'],
//             ].map(([label, val]) => (
//               <div key={label} className="bg-[#f8fafc] rounded-xl p-3 border border-[#edf1f7]">
//                 <p className="text-[11px] font-semibold text-[#64748b]">{label}</p>
//                 <p className="text-sm font-bold text-[#0f172a] mt-0.5">{val}</p>
//               </div>
//             ))}
//           </div>
//         )}
//       </Modal>
//     </div>
//   );
// };

// export default AssetMachineList;
