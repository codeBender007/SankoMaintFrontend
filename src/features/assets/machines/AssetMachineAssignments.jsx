// import { useState } from 'react';
// import { Users, Factory, Cpu, Repeat, Plus } from 'lucide-react';
// import { useAssets } from '../../../context/AssetContext';
// import SummaryCard from '../../../components/common/SummaryCard';
// import SearchInput from '../../../components/common/SearchInput';
// import StatusBadge from '../../../components/common/StatusBadge';
// import TablePagination from '../../../components/common/TablePagination';
// import Modal from '../../../components/common/Modal';
// import { usePagination } from '../../../hooks/usePagination';
// import { PRODUCTION_LINES, SHIFTS, WORK_CENTERS } from '../assetData';

// const inputCls =
//   'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]';

// const AssetMachineAssignments = () => {
//   const { machines, machineAssignments, upsertMachineAssignment } = useAssets();

//   const [searchQuery, setSearchQuery] = useState('');
//   const [lineFilter, setLineFilter] = useState('All');
//   const [isModalOpen, setIsModalOpen] = useState(false);

//   const [form, setForm] = useState({
//     machineId: machines[0]?.id || 'IMM-01',
//     line: PRODUCTION_LINES[0],
//     workCenter: WORK_CENTERS[0],
//     operator: '',
//     shift: SHIFTS[0],
//     mountedMould: 'None',
//     status: 'Assigned',
//   });

//   const assignedCount = machineAssignments.filter((a) => a.status === 'Assigned').length;
//   const standbyCount = machineAssignments.filter((a) => a.status === 'Standby').length;
//   const activeLines = new Set(machineAssignments.map((a) => a.line)).size;

//   const filtered = machineAssignments.filter((a) => {
//     const matchesLine = lineFilter === 'All' || a.line === lineFilter;
//     const q = searchQuery.trim().toLowerCase();
//     const matchesSearch =
//       !q ||
//       [a.machineId, a.machineName, a.operator, a.workCenter, a.mountedMould]
//         .filter(Boolean)
//         .some((v) => String(v).toLowerCase().includes(q));
//     return matchesLine && matchesSearch;
//   });

//   const pagination = usePagination(filtered, 10, `${searchQuery}|${lineFilter}`);

//   const openReassignModal = (assignment = null) => {
//     if (assignment) {
//       setForm({
//         machineId: assignment.machineId,
//         line: assignment.line,
//         workCenter: assignment.workCenter,
//         operator: assignment.operator === 'Unassigned' ? '' : assignment.operator,
//         shift: assignment.shift,
//         mountedMould: assignment.mountedMould || 'None',
//         status: assignment.status,
//       });
//     }
//     setIsModalOpen(true);
//   };

//   const handleSubmit = (e) => {
//     e.preventDefault();
//     const targetMachine = machines.find((m) => m.id === form.machineId);
//     upsertMachineAssignment({
//       machineId: form.machineId,
//       machineName: targetMachine?.name || form.machineId,
//       line: form.line,
//       workCenter: form.workCenter,
//       operator: form.operator.trim() || 'Unassigned',
//       shift: form.shift,
//       mountedMould: form.mountedMould.trim() || 'None',
//       status: form.operator.trim() ? 'Assigned' : form.status,
//       assignedSince: new Date().toISOString().slice(0, 10),
//     });
//     setIsModalOpen(false);
//   };

//   return (
//     <div className="space-y-5">
//       <div className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
//         <div>
//           <h2 className="text-lg font-extrabold text-[#0f172a]">
//             Machine Assignments & Allocation
//           </h2>
//           <p className="text-xs text-[#64748b] mt-0.5">
//             Allocate machines to production lines, work centers, shift operators, and active moulds.
//           </p>
//         </div>
//         <button
//           type="button"
//           onClick={() => openReassignModal(null)}
//           className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer shrink-0"
//         >
//           <Plus className="w-4 h-4" />
//           <span>Allocate Machine</span>
//         </button>
//       </div>

//       <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
//         <SummaryCard
//           title="Assigned Machines"
//           value={assignedCount}
//           support="Allocated to operators"
//           icon={Cpu}
//           iconBg="bg-[#e8f8ef] text-[#15803d]"
//         />
//         <SummaryCard
//           title="Active Lines"
//           value={activeLines}
//           support="Production lines covered"
//           icon={Factory}
//           iconBg="bg-[#eef4ff] text-[#0c1bd6]"
//         />
//         <SummaryCard
//           title="Work Centers"
//           value={WORK_CENTERS.length}
//           support="Configured plant bays"
//           icon={Users}
//           iconBg="bg-[#eef4ff] text-[#0c1bd6]"
//         />
//         <SummaryCard
//           title="Standby / Unassigned"
//           value={standbyCount}
//           support="Available for allocation"
//           icon={Repeat}
//           iconBg="bg-[#f1f5f9] text-[#475569]"
//         />
//       </div>

//       <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
//         <div className="p-4 sm:p-5 border-b border-[#edf1f7] flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
//           <SearchInput
//             value={searchQuery}
//             onChange={setSearchQuery}
//             placeholder="Search machine, operator, work center, or mould..."
//             className="w-full sm:w-80"
//           />
//           <select
//             value={lineFilter}
//             onChange={(e) => setLineFilter(e.target.value)}
//             className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
//           >
//             <option value="All">All Lines</option>
//             {PRODUCTION_LINES.map((l) => (
//               <option key={l} value={l}>
//                 {l}
//               </option>
//             ))}
//           </select>
//         </div>

//         <div className="overflow-x-auto">
//           <table className="w-full text-left border-collapse">
//             <thead>
//               <tr className="bg-[#f8fafc] border-b border-[#edf1f7] text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
//                 <th className="py-3.5 px-4">Machine</th>
//                 <th className="py-3.5 px-4">Production Line</th>
//                 <th className="py-3.5 px-4">Work Center</th>
//                 <th className="py-3.5 px-4">Operator & Shift</th>
//                 <th className="py-3.5 px-4">Mounted Mould</th>
//                 <th className="py-3.5 px-4">Status</th>
//                 <th className="py-3.5 px-4 text-right">Action</th>
//               </tr>
//             </thead>
//             <tbody className="divide-y divide-[#edf1f7] text-xs">
//               {pagination.paginatedData.map((a) => (
//                 <tr key={a.id} className="hover:bg-[#f8fafc]/80">
//                   <td className="py-3.5 px-4">
//                     <div className="font-bold text-[#0c1bd6]">{a.machineId}</div>
//                     <div className="text-[11px] font-semibold text-[#0f172a]">{a.machineName}</div>
//                   </td>
//                   <td className="py-3.5 px-4 font-semibold text-[#334155]">{a.line}</td>
//                   <td className="py-3.5 px-4 text-[#475569]">{a.workCenter}</td>
//                   <td className="py-3.5 px-4">
//                     <div className="font-bold text-[#0f172a]">{a.operator}</div>
//                     <div className="text-[11px] text-[#64748b]">{a.shift}</div>
//                   </td>
//                   <td className="py-3.5 px-4 font-semibold text-[#0c1bd6]">
//                     {a.mountedMould || 'None'}
//                   </td>
//                   <td className="py-3.5 px-4">
//                     <StatusBadge status={a.status} showDot />
//                   </td>
//                   <td className="py-3.5 px-4 text-right">
//                     <button
//                       type="button"
//                       onClick={() => openReassignModal(a)}
//                       className="px-3 py-1.5 rounded-lg bg-[#eef4ff] hover:bg-[#dbeafe] text-[#0c1bd6] font-bold cursor-pointer"
//                     >
//                       Reassign
//                     </button>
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
//         title="Allocate / Reassign Machine"
//         subtitle="Update line, work center, operator, and shift assignment"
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
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Production Line
//               </label>
//               <select
//                 value={form.line}
//                 onChange={(e) => setForm({ ...form, line: e.target.value })}
//                 className={inputCls}
//               >
//                 {PRODUCTION_LINES.map((l) => (
//                   <option key={l} value={l}>
//                     {l}
//                   </option>
//                 ))}
//               </select>
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Work Center
//               </label>
//               <select
//                 value={form.workCenter}
//                 onChange={(e) => setForm({ ...form, workCenter: e.target.value })}
//                 className={inputCls}
//               >
//                 {WORK_CENTERS.map((wc) => (
//                   <option key={wc} value={wc}>
//                     {wc}
//                   </option>
//                 ))}
//               </select>
//             </div>
//           </div>

//           <div className="grid grid-cols-2 gap-3">
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Operator</label>
//               <input
//                 type="text"
//                 value={form.operator}
//                 onChange={(e) => setForm({ ...form, operator: e.target.value })}
//                 className={inputCls}
//                 placeholder="e.g. Amit Verma"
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
//               className="px-4 py-2 rounded-xl bg-[#0c1bd6] text-white font-bold cursor-pointer"
//             >
//               Save Allocation
//             </button>
//           </div>
//         </form>
//       </Modal>
//     </div>
//   );
// };

// export default AssetMachineAssignments;
