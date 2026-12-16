// import { useState } from 'react';
// import { BarChart3, Clock, AlertCircle, Activity, Plus } from 'lucide-react';
// import {
//   ResponsiveContainer,
//   BarChart,
//   Bar,
//   XAxis,
//   YAxis,
//   Tooltip,
//   CartesianGrid,
// } from 'recharts';
// import { useAssets } from '../../../context/AssetContext';
// import SummaryCard from '../../../components/common/SummaryCard';
// import SearchInput from '../../../components/common/SearchInput';
// import TablePagination from '../../../components/common/TablePagination';
// import Modal from '../../../components/common/Modal';
// import { usePagination } from '../../../hooks/usePagination';
// import { SHIFTS } from '../assetData';

// const inputCls =
//   'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0b57d0]';

// const AssetMachineDowntime = () => {
//   const { machines, machineDowntimeLogs, addMachineDowntimeLog } = useAssets();

//   const [searchQuery, setSearchQuery] = useState('');
//   const [shiftFilter, setShiftFilter] = useState('All');
//   const [isModalOpen, setIsModalOpen] = useState(false);

//   const [form, setForm] = useState({
//     machineId: machines[0]?.id || 'IMM-01',
//     shift: SHIFTS[0],
//     date: new Date().toISOString().slice(0, 10),
//     plannedRuntimeHrs: '8.0',
//     downtimeHrs: '0.5',
//     reason: '',
//   });

//   const avgOee = machineDowntimeLogs.length
//     ? (
//         machineDowntimeLogs.reduce((acc, d) => acc + Number(d.oee || 0), 0) /
//         machineDowntimeLogs.length
//       ).toFixed(1)
//     : '0.0';

//   const totalRuntime = machineDowntimeLogs
//     .reduce((acc, d) => acc + Number(d.actualRuntimeHrs || 0), 0)
//     .toFixed(1);

//   const totalDowntime = machineDowntimeLogs
//     .reduce((acc, d) => acc + Number(d.downtimeHrs || 0), 0)
//     .toFixed(1);

//   const filtered = machineDowntimeLogs.filter((d) => {
//     const matchesShift = shiftFilter === 'All' || d.shift === shiftFilter;
//     const q = searchQuery.trim().toLowerCase();
//     const matchesSearch =
//       !q ||
//       [d.id, d.machineId, d.machineName, d.reason]
//         .filter(Boolean)
//         .some((v) => String(v).toLowerCase().includes(q));
//     return matchesShift && matchesSearch;
//   });

//   const pagination = usePagination(filtered, 10, `${searchQuery}|${shiftFilter}`);

//   const chartData = machineDowntimeLogs.slice(0, 8).map((d) => ({
//     name: d.machineId,
//     Runtime: Number(d.actualRuntimeHrs),
//     Downtime: Number(d.downtimeHrs),
//   }));

//   const handleSubmit = (e) => {
//     e.preventDefault();
//     const planned = Math.max(0.5, Number(form.plannedRuntimeHrs) || 8);
//     const dt = Math.max(0, Math.min(planned, Number(form.downtimeHrs) || 0));
//     const actual = Number((planned - dt).toFixed(1));
//     const avail = Number(((actual / planned) * 100).toFixed(1));
//     const oee = Number((avail * 0.94).toFixed(1));
//     const targetMachine = machines.find((m) => m.id === form.machineId);

//     addMachineDowntimeLog({
//       machineId: form.machineId,
//       machineName: targetMachine?.name || form.machineId,
//       shift: form.shift,
//       date: form.date,
//       plannedRuntimeHrs: planned,
//       actualRuntimeHrs: actual,
//       downtimeHrs: dt,
//       reason: form.reason.trim() || 'Unplanned Stop',
//       availability: avail,
//       oee,
//     });
//     setIsModalOpen(false);
//     setForm((prev) => ({ ...prev, reason: '' }));
//   };

//   return (
//     <div className="space-y-5">
//       <div className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
//         <div>
//           <h2 className="text-lg font-extrabold text-[#0f172a]">
//             Downtime & Utilization (OEE)
//           </h2>
//           <p className="text-xs text-[#64748b] mt-0.5">
//             Shift-wise runtime tracking, OEE efficiency, and unplanned downtime logs.
//           </p>
//         </div>
//         <button
//           type="button"
//           onClick={() => setIsModalOpen(true)}
//           className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold shadow-[0_6px_16px_rgba(11,87,208,0.22)] cursor-pointer shrink-0"
//         >
//           <Plus className="w-4 h-4" />
//           <span>Log Shift / Downtime</span>
//         </button>
//       </div>

//       <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
//         <SummaryCard
//           title="Average OEE"
//           value={`${avgOee}%`}
//           support="Across logged shifts"
//           icon={BarChart3}
//           iconBg="bg-[#eef4ff] text-[#0b57d0]"
//         />
//         <SummaryCard
//           title="Total Runtime"
//           value={`${totalRuntime} hrs`}
//           support="Productive machine hours"
//           icon={Activity}
//           iconBg="bg-[#e8f8ef] text-[#15803d]"
//         />
//         <SummaryCard
//           title="Total Downtime"
//           value={`${totalDowntime} hrs`}
//           support="Planned & unplanned stops"
//           icon={Clock}
//           iconBg="bg-[#feeceb] text-[#b91c1c]"
//         />
//         <SummaryCard
//           title="Logged Events"
//           value={machineDowntimeLogs.length}
//           support="Shift utilization entries"
//           icon={AlertCircle}
//           iconBg="bg-[#fff4e5] text-[#c2410c]"
//         />
//       </div>

//       {/* Chart */}
//       <div className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
//         <h3 className="text-sm font-extrabold text-[#0f172a] mb-4">
//           Runtime vs Downtime Hours by Machine
//         </h3>
//         <div className="h-64 w-full">
//           <ResponsiveContainer width="100%" height="100%">
//             <BarChart data={chartData}>
//               <CartesianGrid strokeDasharray="3 3" stroke="#edf1f7" />
//               <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
//               <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
//               <Tooltip />
//               <Bar dataKey="Runtime" fill="#0b57d0" radius={[6, 6, 0, 0]} />
//               <Bar dataKey="Downtime" fill="#ef4444" radius={[6, 6, 0, 0]} />
//             </BarChart>
//           </ResponsiveContainer>
//         </div>
//       </div>

//       {/* Table */}
//       <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
//         <div className="p-4 sm:p-5 border-b border-[#edf1f7] flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
//           <SearchInput
//             value={searchQuery}
//             onChange={setSearchQuery}
//             placeholder="Search machine or downtime reason..."
//             className="w-full sm:w-80"
//           />
//           <select
//             value={shiftFilter}
//             onChange={(e) => setShiftFilter(e.target.value)}
//             className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0b57d0]"
//           >
//             <option value="All">All Shifts</option>
//             {SHIFTS.map((s) => (
//               <option key={s} value={s}>
//                 {s}
//               </option>
//             ))}
//           </select>
//         </div>

//         <div className="overflow-x-auto">
//           <table className="w-full text-left border-collapse">
//             <thead>
//               <tr className="bg-[#f8fafc] border-b border-[#edf1f7] text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
//                 <th className="py-3.5 px-4">Log ID</th>
//                 <th className="py-3.5 px-4">Machine</th>
//                 <th className="py-3.5 px-4">Date & Shift</th>
//                 <th className="py-3.5 px-4">Planned / Actual</th>
//                 <th className="py-3.5 px-4">Downtime</th>
//                 <th className="py-3.5 px-4">Primary Reason</th>
//                 <th className="py-3.5 px-4">OEE</th>
//               </tr>
//             </thead>
//             <tbody className="divide-y divide-[#edf1f7] text-xs">
//               {pagination.paginatedData.map((d) => (
//                 <tr key={d.id} className="hover:bg-[#f8fafc]/80">
//                   <td className="py-3.5 px-4 font-bold text-[#0b57d0]">{d.id}</td>
//                   <td className="py-3.5 px-4">
//                     <div className="font-bold text-[#0f172a]">{d.machineId}</div>
//                     <div className="text-[11px] text-[#64748b]">{d.machineName}</div>
//                   </td>
//                   <td className="py-3.5 px-4">
//                     <div className="font-semibold text-[#0f172a]">{d.date}</div>
//                     <div className="text-[11px] text-[#64748b]">{d.shift}</div>
//                   </td>
//                   <td className="py-3.5 px-4 font-semibold text-[#334155]">
//                     {d.plannedRuntimeHrs}h / {d.actualRuntimeHrs}h
//                   </td>
//                   <td className="py-3.5 px-4 font-bold text-[#b91c1c]">{d.downtimeHrs} hrs</td>
//                   <td className="py-3.5 px-4 text-[#334155] font-medium">{d.reason}</td>
//                   <td className="py-3.5 px-4">
//                     <span
//                       className={`px-2.5 py-1 rounded-full font-bold text-xs ${
//                         d.oee >= 85
//                           ? 'bg-[#e8f8ef] text-[#15803d]'
//                           : d.oee >= 70
//                           ? 'bg-[#fff4e5] text-[#c2410c]'
//                           : 'bg-[#feeceb] text-[#b91c1c]'
//                       }`}
//                     >
//                       {d.oee}%
//                     </span>
//                   </td>
//                 </tr>
//               ))}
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

//       <Modal
//         isOpen={isModalOpen}
//         onClose={() => setIsModalOpen(false)}
//         title="Log Shift Runtime & Downtime"
//         subtitle="Record shift utilization and downtime reason"
//         maxWidth="max-w-md"
//       >
//         <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
//           <div>
//             <label className="block text-[11px] font-bold text-[#475569] mb-1">Machine</label>
//             <select
//               value={form.machineId}
//               onChange={(e) => setForm({ ...form, machineId: e.target.value })}
//               className={inputCls}
//             >
//               {machines.map((m) => (
//                 <option key={m.id} value={m.id}>
//                   {m.id} — {m.name}
//                 </option>
//               ))}
//             </select>
//           </div>
//           <div className="grid grid-cols-2 gap-3">
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Date</label>
//               <input
//                 type="date"
//                 value={form.date}
//                 onChange={(e) => setForm({ ...form, date: e.target.value })}
//                 className={inputCls}
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Shift</label>
//               <select
//                 value={form.shift}
//                 onChange={(e) => setForm({ ...form, shift: e.target.value })}
//                 className={inputCls}
//               >
//                 {SHIFTS.map((s) => (
//                   <option key={s} value={s}>
//                     {s}
//                   </option>
//                 ))}
//               </select>
//             </div>
//           </div>
//           <div className="grid grid-cols-2 gap-3">
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Planned Runtime (hrs)
//               </label>
//               <input
//                 type="number"
//                 step="0.5"
//                 min="1"
//                 value={form.plannedRuntimeHrs}
//                 onChange={(e) => setForm({ ...form, plannedRuntimeHrs: e.target.value })}
//                 className={inputCls}
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Downtime (hrs)
//               </label>
//               <input
//                 type="number"
//                 step="0.1"
//                 min="0"
//                 value={form.downtimeHrs}
//                 onChange={(e) => setForm({ ...form, downtimeHrs: e.target.value })}
//                 className={inputCls}
//               />
//             </div>
//           </div>
//           <div>
//             <label className="block text-[11px] font-bold text-[#475569] mb-1">
//               Downtime Reason *
//             </label>
//             <input
//               type="text"
//               required
//               value={form.reason}
//               onChange={(e) => setForm({ ...form, reason: e.target.value })}
//               className={inputCls}
//               placeholder="e.g. Nozzle purge, Mould changeover, Sensor fault"
//             />
//           </div>
//           <div className="flex justify-end gap-2.5 pt-2">
//             <button
//               type="button"
//               onClick={() => setIsModalOpen(false)}
//               className="px-4 py-2 rounded-xl bg-[#f1f5f9] text-[#334155] font-bold cursor-pointer"
//             >
//               Cancel
//             </button>
//             <button
//               type="submit"
//               className="px-4 py-2 rounded-xl bg-[#0b57d0] text-white font-bold cursor-pointer"
//             >
//               Save Entry
//             </button>
//           </div>
//         </form>
//       </Modal>
//     </div>
//   );
// };

// export default AssetMachineDowntime;
