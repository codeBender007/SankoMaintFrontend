import { useSearchParams } from 'react-router-dom';
import { List, PlusCircle, Sliders, Wrench, Gauge, Repeat } from 'lucide-react';
import AssetMouldList from './AssetMouldList';
import AssetMouldRegister from './AssetMouldRegister';
import AssetMouldSpecs from './AssetMouldSpecs';
import AssetMouldMaintenance from './AssetMouldMaintenance';
import AssetMouldShotLife from './AssetMouldShotLife';
import AssetMouldAssignments from './AssetMouldAssignments';

const TABS = [
  { id: 'list', label: 'All Moulds', icon: List },
  { id: 'register', label: 'Add / Register Mould', icon: PlusCircle },
  { id: 'specs', label: 'Specs & Tooling Details', icon: Sliders },
  { id: 'maintenance', label: 'Maintenance & Refurbishment', icon: Wrench },
  { id: 'shot-life', label: 'Shot Count & Tool Life', icon: Gauge },
  { id: 'assignments', label: 'Mould Assignments', icon: Repeat },
];

const AssetMouldManagement = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'list';

  const handleTabChange = (tabId) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tabId);
    setSearchParams(next);
  };

  return (
    <div className="space-y-5">
      {/* Unified Section Tab Bar */}
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-2 shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#0c1bd6] text-white shadow-[0_4px_12px_rgba(12,27,214,0.22)]'
                    : 'text-[#64748b] hover:bg-[#f4f7fb] hover:text-[#0f172a]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tab View */}
      {activeTab === 'list' && <AssetMouldList />}
      {activeTab === 'register' && <AssetMouldRegister />}
      {activeTab === 'specs' && <AssetMouldSpecs />}
      {activeTab === 'maintenance' && <AssetMouldMaintenance />}
      {activeTab === 'shot-life' && <AssetMouldShotLife />}
      {activeTab === 'assignments' && <AssetMouldAssignments />}
    </div>
  );
};

export default AssetMouldManagement;
