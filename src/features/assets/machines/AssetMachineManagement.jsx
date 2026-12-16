// import { useSearchParams } from 'react-router-dom';
// import { List, PlusCircle, Sliders, Wrench, BarChart3, Repeat } from 'lucide-react';
// import AssetMachineList from './AssetMachineList';
// import AssetMachineRegister from './AssetMachineRegister';
// import AssetMachineSpecs from './AssetMachineSpecs';
// import AssetMachineMaintenance from './AssetMachineMaintenance';
// import AssetMachineDowntime from './AssetMachineDowntime';
// import AssetMachineAssignments from './AssetMachineAssignments';

// const TABS = [
//   { id: 'list', label: 'All Machines', icon: List },
//   { id: 'register', label: 'Add / Register Machine', icon: PlusCircle },
//   { id: 'specs', label: 'Specs & Capabilities', icon: Sliders },
//   { id: 'maintenance', label: 'Maintenance & Servicing', icon: Wrench },
//   { id: 'downtime', label: 'Downtime & Utilization', icon: BarChart3 },
//   { id: 'assignments', label: 'Machine Assignments', icon: Repeat },
// ];

// const AssetMachineManagement = () => {
//   const [searchParams, setSearchParams] = useSearchParams();
//   const activeTab = searchParams.get('tab') || 'list';

//   const handleTabChange = (tabId) => {
//     const next = new URLSearchParams(searchParams);
//     next.set('tab', tabId);
//     setSearchParams(next);
//   };

//   return (
//     <div className="space-y-5">
//       {/* Unified Section Tab Bar */}
//       <div className="bg-white rounded-2xl border border-[#edf1f7] p-2 shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-x-auto">
//         <div className="flex items-center gap-1.5 min-w-max">
//           {TABS.map((tab) => {
//             const Icon = tab.icon;
//             const isActive = activeTab === tab.id;
//             return (
//               <button
//                 key={tab.id}
//                 type="button"
//                 onClick={() => handleTabChange(tab.id)}
//                 className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
//                   isActive
//                     ? 'bg-[#0b57d0] text-white shadow-[0_4px_12px_rgba(11,87,208,0.22)]'
//                     : 'text-[#64748b] hover:bg-[#f4f7fb] hover:text-[#0f172a]'
//                 }`}
//               >
//                 <Icon className="w-4 h-4 shrink-0" />
//                 <span>{tab.label}</span>
//               </button>
//             );
//           })}
//         </div>
//       </div>

//       {/* Active Tab View */}
//       {activeTab === 'list' && <AssetMachineList />}
//       {activeTab === 'register' && <AssetMachineRegister />}
//       {activeTab === 'specs' && <AssetMachineSpecs />}
//       {activeTab === 'maintenance' && <AssetMachineMaintenance />}
//       {activeTab === 'downtime' && <AssetMachineDowntime />}
//       {activeTab === 'assignments' && <AssetMachineAssignments />}
//     </div>
//   );
// };

// export default AssetMachineManagement;
