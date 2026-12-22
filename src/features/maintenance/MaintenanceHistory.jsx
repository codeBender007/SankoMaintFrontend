import { useSearchParams } from 'react-router-dom';
import { ClipboardCheck, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import MachineInspectionHistory from '../machines/MachineInspectionHistory';
import PMHistory from './PMHistory';

const MaintenanceHistory = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeRole, user, hasPermission } = useAuth();
  const normRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const isAllowedWorkflowRole =
    normRole === 'admin' ||
    normRole === 'engineer' ||
    normRole === 'technician';
  const isProductionEngineer = normRole === 'production engineer';

  const canViewInspectionHistory =
    !isProductionEngineer &&
    (isAllowedWorkflowRole || hasPermission('inspections.view'));
  const canViewPmHistory =
    !isProductionEngineer &&
    (isAllowedWorkflowRole || hasPermission('pm.view_history'));

  const rawTab = searchParams.get('tab');
  const activeTab =
    rawTab === 'pm' && canViewPmHistory
      ? 'pm'
      : rawTab === 'inspection' && canViewInspectionHistory
        ? 'inspection'
        : canViewInspectionHistory
          ? 'inspection'
          : 'pm';

  const handleTabChange = (tabId) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tabId);
    if (tabId !== 'inspection') {
      next.delete('machineId');
    }
    setSearchParams(next, { replace: true });
  };

  const tabs = [
    canViewInspectionHistory && {
      id: 'inspection',
      label: 'Machine Inspection History',
      icon: ClipboardCheck,
    },
    canViewPmHistory && {
      id: 'pm',
      label: 'Preventive Maintenance History',
      icon: ShieldCheck,
    },
  ].filter(Boolean);

  return (
    <div className="space-y-5">
      {/* Module Tabs Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center bg-white border border-[#edf1f7] p-1 rounded-2xl shadow-[0_2px_10px_rgba(15,23,42,0.03)] gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${isActive
                    ? 'bg-[#0c1bd6] text-white shadow-[0_4px_12px_rgba(12,27,214,0.22)]'
                    : 'text-[#475569] hover:text-[#0c1bd6]'
                  }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <span
          className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold shrink-0 ${activeTab === 'inspection'
              ? 'bg-[#eef4ff] text-[#0c1bd6]'
              : 'bg-[#e8f8ef] text-[#15803d]'
            }`}
        >
          {activeTab === 'inspection'
            ? 'Machine Inspection Records'
            : 'Preventive Maintenance Records'}
        </span>
      </div>

      {activeTab === 'inspection' && canViewInspectionHistory && (
        <MachineInspectionHistory embedded />
      )}

      {activeTab === 'pm' && canViewPmHistory && <PMHistory embedded />}
    </div>
  );
};

export default MaintenanceHistory;
