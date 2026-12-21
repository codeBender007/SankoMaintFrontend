import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, AlertTriangle, FileText } from 'lucide-react';
import MouldStatus from './MouldStatus';
import MouldBreakdown from './MouldBreakdown';
import MouldRCA from './MouldRCA';

const TABS = [
  { id: 'status', label: 'Moulds Status', icon: Activity },
  { id: 'breakdown', label: 'Breakdown', icon: AlertTriangle },
  { id: 'rca', label: 'RCA Management', icon: FileText },
];

const MouldManagement = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'status';
  const [pendingBreakdownId, setPendingBreakdownId] = useState('');

  const handleTabChange = (tabId) => {
    if (tabId !== 'rca') setPendingBreakdownId('');
    setSearchParams({ tab: tabId });
  };

  const handleOpenRcaFromBreakdown = (breakdownId) => {
    setPendingBreakdownId(breakdownId);
    setSearchParams({ tab: 'rca' });
  };

  return (
    <div className="space-y-5">
      {/* Moulds Management Section Switcher (mirrors Machine Management's 3 core modules) */}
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
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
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

      {activeTab === 'status' && <MouldStatus />}
      {activeTab === 'breakdown' && (
        <MouldBreakdown onOpenRcaTab={handleOpenRcaFromBreakdown} />
      )}
      {activeTab === 'rca' && (
        <MouldRCA
          key={pendingBreakdownId || 'default'}
          initialBreakdownId={pendingBreakdownId}
        />
      )}
    </div>
  );
};

export default MouldManagement;
