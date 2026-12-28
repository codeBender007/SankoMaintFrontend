import { useAuth } from '../../../context/AuthContext';
import PMHistory from './PMHistory';

const MaintenanceHistory = () => {
  const { activeRole, user, hasPermission } = useAuth();
  const normRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const isAllowedWorkflowRole =
    normRole === 'admin' ||
    normRole === 'engineer' ||
    normRole === 'technician';
  const isProductionEngineer = normRole === 'production engineer';

  const canViewPmHistory =
    !isProductionEngineer &&
    (isAllowedWorkflowRole ||
      hasPermission('pm.view_history') ||
      hasPermission('inspections.view'));

  if (!canViewPmHistory) return null;

  return (
    <div className="space-y-5">
      <PMHistory embedded />
    </div>
  );
};

export default MaintenanceHistory;
