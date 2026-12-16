// import { useState } from 'react';
// import { useNavigate } from 'react-router-dom';
// import { CheckCircle2, Cpu, ArrowRight } from 'lucide-react';
// import { useAssets } from '../../../context/AssetContext';
// import { EQUIPMENT_TYPES, MACHINE_STATUSES } from '../../machines/machineService';
// import { PRODUCTION_LINES, SHIFTS, WORK_CENTERS } from '../assetData';
// import StatusBadge from '../../../components/common/StatusBadge';

// const ID_PREFIX = {
//   'Injection Moulding Machine': 'IMM',
//   'Twin Loader': 'TL',
//   'Hot Air Dryer': 'HAD',
// };

// const inputCls =
//   'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:bg-white focus:border-[#0b57d0]';

// const AssetMachineRegister = () => {
//   const navigate = useNavigate();
//   const { machines, registerMachine } = useAssets();

//   const getNextId = (equipmentType) => {
//     const prefix = ID_PREFIX[equipmentType] || 'AST';
//     const count = machines.filter((m) => m.id.startsWith(`${prefix}-`)).length + 1;
//     return `${prefix}-${String(count).padStart(2, '0')}`;
//   };

//   const [form, setForm] = useState({
//     equipmentType: EQUIPMENT_TYPES[0],
//     id: getNextId(EQUIPMENT_TYPES[0]),
//     name: '',
//     category: 'A',
//     make: '',
//     model: '',
//     type: 'Servo',
//     serialNo: '',
//     yearOfManufacture: '2026',
//     installationDate: new Date().toISOString().slice(0, 10),
//     maxLoad: '',
//     line: PRODUCTION_LINES[0],
//     zone: 'Zone A1',
//     tonnage: '',
//     screwDiameter: '',
//     maxShotWeight: '',
//     motorRating: '',
//     status: 'Running',
//     workCenter: WORK_CENTERS[0],
//     operator: '',
//     shift: SHIFTS[0],
//   });

//   const [error, setError] = useState('');
//   const [successMsg, setSuccessMsg] = useState('');

//   const handleTypeChange = (nextType) => {
//     setForm((prev) => ({
//       ...prev,
//       equipmentType: nextType,
//       id: getNextId(nextType),
//     }));
//   };

//   const handleSubmit = (e) => {
//     e.preventDefault();
//     setError('');
//     setSuccessMsg('');

//     if (!form.id.trim() || !form.name.trim() || !form.make.trim() || !form.model.trim()) {
//       setError('Please fill in Machine ID, Machine Name, Make, and Model.');
//       return;
//     }
//     if (machines.some((m) => m.id.toLowerCase() === form.id.trim().toLowerCase())) {
//       setError(`Machine ID "${form.id.trim()}" already exists.`);
//       return;
//     }

//     const formattedInstall = form.installationDate
//       ? new Date(form.installationDate).toLocaleDateString('en-GB', {
//         day: '2-digit',
//         month: 'short',
//         year: 'numeric',
//       })
//       : '—';

//     registerMachine(
//       {
//         id: form.id.trim().toUpperCase(),
//         name: form.name.trim(),
//         equipmentType: form.equipmentType,
//         category: form.equipmentType === 'Injection Moulding Machine' ? form.category : '',
//         make: form.make.trim(),
//         model: form.model.trim(),
//         type: form.type,
//         serialNo: form.serialNo.trim() || '—',
//         yearOfManufacture: form.yearOfManufacture.trim() || '2026',
//         installationDate: formattedInstall,
//         maxLoad: form.maxLoad.trim() || '—',
//         line: form.line,
//         status: form.status,
//         load: form.status === 'Running' ? '75%' : '0%',
//         uptime: '100.0%',
//         runningHours: '0 hrs',
//         lastMaintenance: formattedInstall,
//         lastUpdated: 'Just now',
//       },
//       {
//         tonnage: form.tonnage.trim() || '—',
//         clampingForce: form.tonnage.trim() || '—',
//         zone: form.zone.trim() || 'Zone A1',
//         screwDiameter: form.screwDiameter.trim() || '—',
//         maxShotWeight: form.maxShotWeight.trim() || '—',
//         motorRating: form.motorRating.trim() || '—',
//       },
//       {
//         workCenter: form.workCenter,
//         operator: form.operator.trim() || 'Unassigned',
//         shift: form.shift,
//       }
//     );

//     setSuccessMsg(`Machine ${form.id.trim().toUpperCase()} (${form.name.trim()}) registered successfully.`);
//     setForm((prev) => ({
//       ...prev,
//       id: getNextId(prev.equipmentType),
//       name: '',
//       make: '',
//       model: '',
//       serialNo: '',
//       maxLoad: '',
//       tonnage: '',
//       screwDiameter: '',
//       maxShotWeight: '',
//       motorRating: '',
//       operator: '',
//     }));
//   };

//   return (
//     <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
//       {/* Registration Form */}
//       <form
//         onSubmit={handleSubmit}
//         className="xl:col-span-2 bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-5 sm:p-6 space-y-6"
//       >
//         <div className="border-b border-[#edf1f7] pb-4">
//           <h2 className="text-lg font-extrabold text-[#0f172a]">Add / Register Machine</h2>
//           <p className="text-xs text-[#64748b] mt-0.5">
//             Register a new machine asset with technical capabilities, zone, and initial work center assignment.
//           </p>
//         </div>

//         {error && (
//           <div className="p-3.5 rounded-xl bg-[#feeceb] border border-red-200 text-xs font-semibold text-[#b91c1c]">
//             {error}
//           </div>
//         )}

//         {successMsg && (
//           <div className="p-3.5 rounded-xl bg-[#e8f8ef] border border-emerald-200 text-xs font-semibold text-[#15803d] flex items-center justify-between gap-3">
//             <span className="flex items-center gap-2">
//               <CheckCircle2 className="w-4 h-4 shrink-0" />
//               {successMsg}
//             </span>
//             <button
//               type="button"
//               onClick={() => navigate('/assets/machines?tab=list')}
//               className="inline-flex items-center gap-1 font-bold underline cursor-pointer shrink-0"
//             >
//               View All Machines <ArrowRight className="w-3.5 h-3.5" />
//             </button>
//           </div>
//         )}

//         {/* Section 1: Identity */}
//         <div className="space-y-3">
//           <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#475569]">
//             1. Asset Identity
//           </h3>
//           <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Equipment Type *
//               </label>
//               <select
//                 value={form.equipmentType}
//                 onChange={(e) => handleTypeChange(e.target.value)}
//                 className={inputCls}
//               >
//                 {EQUIPMENT_TYPES.map((t) => (
//                   <option key={t} value={t}>
//                     {t}
//                   </option>
//                 ))}
//               </select>
//             </div>

//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Machine ID *
//               </label>
//               <input
//                 type="text"
//                 value={form.id}
//                 onChange={(e) => setForm({ ...form, id: e.target.value })}
//                 className={inputCls}
//                 placeholder="e.g. IMM-13"
//               />
//             </div>

//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Machine Name *
//               </label>
//               <input
//                 type="text"
//                 value={form.name}
//                 onChange={(e) => setForm({ ...form, name: e.target.value })}
//                 className={inputCls}
//                 placeholder="e.g. Toshiba 280T Electric"
//               />
//             </div>

//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Make *</label>
//               <input
//                 type="text"
//                 value={form.make}
//                 onChange={(e) => setForm({ ...form, make: e.target.value })}
//                 className={inputCls}
//                 placeholder="e.g. Toshiba"
//               />
//             </div>

//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Model *</label>
//               <input
//                 type="text"
//                 value={form.model}
//                 onChange={(e) => setForm({ ...form, model: e.target.value })}
//                 className={inputCls}
//                 placeholder="e.g. EC-280SX"
//               />
//             </div>

//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Serial No</label>
//               <input
//                 type="text"
//                 value={form.serialNo}
//                 onChange={(e) => setForm({ ...form, serialNo: e.target.value })}
//                 className={inputCls}
//                 placeholder="e.g. SN-26-44120"
//               />
//             </div>
//           </div>
//         </div>

//         {/* Section 2: Capabilities & Parameters */}
//         <div className="space-y-3 pt-2 border-t border-[#edf1f7]">
//           <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#475569]">
//             2. Technical Specs & Capabilities
//           </h3>
//           <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Clamping Force / Tonnage
//               </label>
//               <input
//                 type="text"
//                 value={form.tonnage}
//                 onChange={(e) => setForm({ ...form, tonnage: e.target.value })}
//                 className={inputCls}
//                 placeholder="e.g. 280 Ton"
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Max Connected Load
//               </label>
//               <input
//                 type="text"
//                 value={form.maxLoad}
//                 onChange={(e) => setForm({ ...form, maxLoad: e.target.value })}
//                 className={inputCls}
//                 placeholder="e.g. 190 A / 45 KW"
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Screw Diameter
//               </label>
//               <input
//                 type="text"
//                 value={form.screwDiameter}
//                 onChange={(e) => setForm({ ...form, screwDiameter: e.target.value })}
//                 className={inputCls}
//                 placeholder="e.g. 55 mm"
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Max Shot Weight
//               </label>
//               <input
//                 type="text"
//                 value={form.maxShotWeight}
//                 onChange={(e) => setForm({ ...form, maxShotWeight: e.target.value })}
//                 className={inputCls}
//                 placeholder="e.g. 480 g"
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Motor Rating
//               </label>
//               <input
//                 type="text"
//                 value={form.motorRating}
//                 onChange={(e) => setForm({ ...form, motorRating: e.target.value })}
//                 className={inputCls}
//                 placeholder="e.g. 45 kW Servo"
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Installation Date
//               </label>
//               <input
//                 type="date"
//                 value={form.installationDate}
//                 onChange={(e) => setForm({ ...form, installationDate: e.target.value })}
//                 className={inputCls}
//               />
//             </div>
//           </div>
//         </div>

//         {/* Section 3: Line, Zone & Allocation */}
//         <div className="space-y-3 pt-2 border-t border-[#edf1f7]">
//           <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#475569]">
//             3. Line, Zone & Initial Assignment
//           </h3>
//           <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Zone / Bay</label>
//               <input
//                 type="text"
//                 value={form.zone}
//                 onChange={(e) => setForm({ ...form, zone: e.target.value })}
//                 className={inputCls}
//                 placeholder="e.g. Zone A1"
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Initial Status
//               </label>
//               <select
//                 value={form.status}
//                 onChange={(e) => setForm({ ...form, status: e.target.value })}
//                 className={inputCls}
//               >
//                 {MACHINE_STATUSES.map((s) => (
//                   <option key={s} value={s}>
//                     {s}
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
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">
//                 Assigned Operator
//               </label>
//               <input
//                 type="text"
//                 value={form.operator}
//                 onChange={(e) => setForm({ ...form, operator: e.target.value })}
//                 className={inputCls}
//                 placeholder="Optional operator name"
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
//         </div>

//         <div className="pt-3 border-t border-[#edf1f7] flex justify-end gap-3">
//           <button
//             type="button"
//             onClick={() => navigate('/assets/machines?tab=list')}
//             className="px-4 py-2.5 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold cursor-pointer"
//           >
//             Cancel
//           </button>
//           <button
//             type="submit"
//             className="px-5 py-2.5 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold shadow-[0_6px_16px_rgba(11,87,208,0.22)] cursor-pointer"
//           >
//             Register Machine Asset
//           </button>
//         </div>
//       </form>

//       {/* Recently Registered Sidebar */}
//       <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-5 space-y-4 h-fit">
//         <div className="flex items-center gap-2.5">
//           <div className="w-9 h-9 rounded-xl bg-[#eef4ff] text-[#0b57d0] flex items-center justify-center">
//             <Cpu className="w-4 h-4" />
//           </div>
//           <div>
//             <h3 className="text-sm font-extrabold text-[#0f172a]">Latest Registered Assets</h3>
//             <p className="text-[11px] text-[#64748b]">Total fleet: {machines.length} machines</p>
//           </div>
//         </div>

//         <div className="space-y-2.5">
//           {machines.slice(0, 6).map((m) => (
//             <div
//               key={m.id}
//               className="p-3 rounded-xl bg-[#f8fafc] border border-[#edf1f7] flex items-center justify-between gap-2"
//             >
//               <div className="min-w-0">
//                 <p className="text-xs font-bold text-[#0f172a] truncate">
//                   {m.id} · {m.name}
//                 </p>
//                 <p className="text-[11px] text-[#64748b] truncate">
//                   {m.make} {m.model} · {m.line}
//                 </p>
//               </div>
//               <StatusBadge status={m.status} className="px-2 py-0.5 text-[10px] shrink-0" />
//             </div>
//           ))}
//         </div>
//       </div>
//     </div>
//   );
// };

// export default AssetMachineRegister;
