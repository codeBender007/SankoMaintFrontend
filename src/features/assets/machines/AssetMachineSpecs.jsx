// import { useState } from 'react';
// import { useSearchParams } from 'react-router-dom';
// import { Sliders, Edit3, Gauge, Zap, Thermometer } from 'lucide-react';
// import { useAssets } from '../../../context/AssetContext';
// import SearchInput from '../../../components/common/SearchInput';
// import StatusBadge from '../../../components/common/StatusBadge';
// import Modal from '../../../components/common/Modal';

// const inputCls =
//   'w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]';

// const AssetMachineSpecs = () => {
//   const [searchParams, setSearchParams] = useSearchParams();
//   const { machines, machineSpecsExtras, updateMachineSpecs } = useAssets();

//   const [searchQuery, setSearchQuery] = useState('');
//   const selectedId = searchParams.get('id') || machines[0]?.id || 'IMM-01';
//   const selectedMachine = machines.find((m) => m.id === selectedId) || machines[0];
//   const selectedSpecs = (selectedMachine && machineSpecsExtras[selectedMachine.id]) || {};

//   const [isEditOpen, setIsEditOpen] = useState(false);
//   const [editForm, setEditForm] = useState({});

//   const filteredList = machines.filter((m) => {
//     const q = searchQuery.trim().toLowerCase();
//     return (
//       !q ||
//       m.id.toLowerCase().includes(q) ||
//       m.name.toLowerCase().includes(q) ||
//       (m.line || '').toLowerCase().includes(q)
//     );
//   });

//   const openEditModal = () => {
//     if (!selectedMachine) return;
//     setEditForm({
//       tonnage: selectedSpecs.tonnage || '',
//       zone: selectedSpecs.zone || '',
//       clampingForce: selectedSpecs.clampingForce || '',
//       screwDiameter: selectedSpecs.screwDiameter || '',
//       maxShotWeight: selectedSpecs.maxShotWeight || '',
//       motorRating: selectedSpecs.motorRating || '',
//       cycleTime: selectedSpecs.cycleTime || '',
//       maxLoad: selectedMachine.maxLoad || '',
//     });
//     setIsEditOpen(true);
//   };

//   const handleSaveSpecs = (e) => {
//     e.preventDefault();
//     if (!selectedMachine) return;
//     updateMachineSpecs(
//       selectedMachine.id,
//       {
//         tonnage: editForm.tonnage,
//         zone: editForm.zone,
//         clampingForce: editForm.clampingForce,
//         screwDiameter: editForm.screwDiameter,
//         maxShotWeight: editForm.maxShotWeight,
//         motorRating: editForm.motorRating,
//         cycleTime: editForm.cycleTime,
//       },
//       { maxLoad: editForm.maxLoad }
//     );
//     setIsEditOpen(false);
//   };

//   return (
//     <div className="space-y-5">
//       <div className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
//         <div>
//           <h2 className="text-lg font-extrabold text-[#0f172a]">
//             Machine Specs & Capabilities
//           </h2>
//           <p className="text-xs text-[#64748b] mt-0.5">
//             Tonnage, clamping force, shot capacity, line/zone mapping, and electrical parameters.
//           </p>
//         </div>
//         {selectedMachine && (
//           <button
//             type="button"
//             onClick={openEditModal}
//             className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer shrink-0"
//           >
//             <Edit3 className="w-3.5 h-3.5" />
//             <span>Edit Specifications</span>
//           </button>
//         )}
//       </div>

//       <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
//         {/* Left Machine Selector */}
//         <div className="lg:col-span-4 bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-4 space-y-3">
//           <SearchInput
//             value={searchQuery}
//             onChange={setSearchQuery}
//             placeholder="Filter machines..."
//           />
//           <div className="max-h-[520px] overflow-y-auto space-y-1.5 pr-1">
//             {filteredList.map((m) => {
//               const active = selectedMachine?.id === m.id;
//               return (
//                 <button
//                   key={m.id}
//                   type="button"
//                   onClick={() => setSearchParams({ tab: 'specs', id: m.id })}
//                   className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
//                     active
//                       ? 'bg-[#eef4ff] border-[#0c1bd6]/40'
//                       : 'bg-[#f8fafc] border-[#edf1f7] hover:bg-white'
//                   }`}
//                 >
//                   <div className="flex items-center justify-between gap-2">
//                     <span className="text-xs font-extrabold text-[#0c1bd6]">{m.id}</span>
//                     <StatusBadge status={m.status} className="px-2 py-0.5 text-[10px]" />
//                   </div>
//                   <p className="text-xs font-bold text-[#0f172a] mt-1 truncate">{m.name}</p>
//                   <p className="text-[11px] text-[#64748b] truncate">
//                     {m.line} · {machineSpecsExtras[m.id]?.tonnage || m.maxLoad || '—'}
//                   </p>
//                 </button>
//               );
//             })}
//           </div>
//         </div>

//         {/* Right Specification Sheet */}
//         {selectedMachine && (
//           <div className="lg:col-span-8 space-y-5">
//             <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-5">
//               <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#edf1f7]">
//                 <div className="flex items-center gap-3">
//                   <div className="w-11 h-11 rounded-2xl bg-[#eef4ff] text-[#0c1bd6] flex items-center justify-center">
//                     <Sliders className="w-5 h-5" />
//                   </div>
//                   <div>
//                     <h3 className="text-base font-extrabold text-[#0f172a]">
//                       {selectedMachine.id} — {selectedMachine.name}
//                     </h3>
//                     <p className="text-xs text-[#64748b]">
//                       {selectedMachine.equipmentType} · {selectedMachine.make} {selectedMachine.model}
//                     </p>
//                   </div>
//                 </div>
//                 <StatusBadge status={selectedMachine.status} showDot />
//               </div>

//               <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 mt-4">
//                 {[
//                   ['Clamping Force / Tonnage', selectedSpecs.clampingForce || selectedSpecs.tonnage || '—', Gauge],
//                   ['Max Connected Load', selectedMachine.maxLoad || '—', Zap],
//                   ['Oil / Operating Temp', selectedSpecs.oilTemp || '—', Thermometer],
//                 ].map(([label, value, Icon]) => (
//                   <div
//                     key={label}
//                     className="p-3.5 rounded-xl bg-[#f8fafc] border border-[#edf1f7] flex items-center gap-3"
//                   >
//                     <div className="w-9 h-9 rounded-xl bg-white border border-[#edf1f7] text-[#0c1bd6] flex items-center justify-center shrink-0">
//                       <Icon className="w-4 h-4" />
//                     </div>
//                     <div className="min-w-0">
//                       <p className="text-[11px] font-semibold text-[#64748b] truncate">{label}</p>
//                       <p className="text-sm font-extrabold text-[#0f172a] truncate">{value}</p>
//                     </div>
//                   </div>
//                 ))}
//               </div>

//               <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 mt-4 text-xs">
//                 {[
//                   ['Production Line', selectedMachine.line || '—'],
//                   ['Zone / Bay', selectedSpecs.zone || 'Main Floor'],
//                   ['Drive Type', selectedMachine.type || '—'],
//                   ['Screw Diameter', selectedSpecs.screwDiameter || '—'],
//                   ['Max Shot Weight', selectedSpecs.maxShotWeight || '—'],
//                   ['Motor Rating', selectedSpecs.motorRating || '—'],
//                   ['Standard Cycle Time', selectedSpecs.cycleTime || '—'],
//                   ['Serial Number', selectedMachine.serialNo || '—'],
//                   ['Year / Installed', `${selectedMachine.yearOfManufacture || '—'} · ${selectedMachine.installationDate || '—'}`],
//                 ].map(([k, v]) => (
//                   <div key={k} className="p-3 rounded-xl border border-[#edf1f7]">
//                     <p className="text-[11px] font-semibold text-[#64748b]">{k}</p>
//                     <p className="text-xs font-bold text-[#0f172a] mt-0.5">{v}</p>
//                   </div>
//                 ))}
//               </div>
//             </div>
//           </div>
//         )}
//       </div>

//       {/* Edit Specs Modal */}
//       <Modal
//         isOpen={isEditOpen}
//         onClose={() => setIsEditOpen(false)}
//         title={`Edit Specs — ${selectedMachine?.id || ''}`}
//         subtitle="Update technical capabilities and zone parameters"
//         maxWidth="max-w-lg"
//       >
//         <form onSubmit={handleSaveSpecs} className="p-6 space-y-4 text-xs">
//           <div className="grid grid-cols-2 gap-3.5">
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Tonnage</label>
//               <input
//                 type="text"
//                 value={editForm.tonnage || ''}
//                 onChange={(e) => setEditForm({ ...editForm, tonnage: e.target.value })}
//                 className={inputCls}
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Zone / Bay</label>
//               <input
//                 type="text"
//                 value={editForm.zone || ''}
//                 onChange={(e) => setEditForm({ ...editForm, zone: e.target.value })}
//                 className={inputCls}
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Clamping Force</label>
//               <input
//                 type="text"
//                 value={editForm.clampingForce || ''}
//                 onChange={(e) => setEditForm({ ...editForm, clampingForce: e.target.value })}
//                 className={inputCls}
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Max Connected Load</label>
//               <input
//                 type="text"
//                 value={editForm.maxLoad || ''}
//                 onChange={(e) => setEditForm({ ...editForm, maxLoad: e.target.value })}
//                 className={inputCls}
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Screw Diameter</label>
//               <input
//                 type="text"
//                 value={editForm.screwDiameter || ''}
//                 onChange={(e) => setEditForm({ ...editForm, screwDiameter: e.target.value })}
//                 className={inputCls}
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Max Shot Weight</label>
//               <input
//                 type="text"
//                 value={editForm.maxShotWeight || ''}
//                 onChange={(e) => setEditForm({ ...editForm, maxShotWeight: e.target.value })}
//                 className={inputCls}
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Motor Rating</label>
//               <input
//                 type="text"
//                 value={editForm.motorRating || ''}
//                 onChange={(e) => setEditForm({ ...editForm, motorRating: e.target.value })}
//                 className={inputCls}
//               />
//             </div>
//             <div>
//               <label className="block text-[11px] font-bold text-[#475569] mb-1">Cycle Time</label>
//               <input
//                 type="text"
//                 value={editForm.cycleTime || ''}
//                 onChange={(e) => setEditForm({ ...editForm, cycleTime: e.target.value })}
//                 className={inputCls}
//               />
//             </div>
//           </div>

//           <div className="flex justify-end gap-2.5 pt-2">
//             <button
//               type="button"
//               onClick={() => setIsEditOpen(false)}
//               className="px-4 py-2 rounded-xl bg-[#f1f5f9] text-[#334155] font-bold cursor-pointer"
//             >
//               Cancel
//             </button>
//             <button
//               type="submit"
//               className="px-4 py-2 rounded-xl bg-[#0c1bd6] text-white font-bold cursor-pointer"
//             >
//               Save Changes
//             </button>
//           </div>
//         </form>
//       </Modal>
//     </div>
//   );
// };

// export default AssetMachineSpecs;
