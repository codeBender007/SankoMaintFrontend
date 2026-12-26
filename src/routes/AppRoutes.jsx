import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import ProtectedRoute from './ProtectedRoute';
import DashboardLayout from '../components/layout/DashboardLayout';
import NotFound from '../components/common/NotFound';
import { useAuth } from '../context/AuthContext';

import Login from '../features/auth/Login';
import Dashboard from '../features/dashboard/Dashboard';
import MachineStatus from '../features/machines/MachineStatus';
import MachineDetails from '../features/machines/MachineDetails';
import DailyChecksheet from '../features/machines/DailyChecksheet';
import PMChecksheet from '../features/machines/PMChecksheet';
import BreakdownManagement from '../features/breakdowns/BreakdownManagement';
import RCAManagement from '../features/breakdowns/RCAManagement';
import RCAForm from '../features/breakdowns/RCAForm';
import RCAReportView from '../features/breakdowns/RCAReportView';
import ProductionMonitoring from '../features/production/ProductionMonitoring';
import ProductionPlan from '../features/production/ProductionPlan';
import PMCalendar from '../features/maintenance/PMCalendar';
import MaintenanceHistory from '../features/maintenance/MaintenanceHistory';
import SparePartsInventory from '../features/inventory/SparePartsInventory';
import ToolManagement from '../features/tools/ToolManagement';
import ToolDetails from '../features/tools/ToolDetails';
import UserManagement from '../features/users/UserManagement';
import RolesPermissions from '../features/roles/RolesPermissions';
import MouldStatus from '../features/assets/moulds/MouldStatus';
import MouldDetails from '../features/assets/moulds/MouldDetails';
import MouldBreakdownPage from '../features/assets/moulds/MouldBreakdownPage';
import MouldRCAPage from '../features/assets/moulds/MouldRCAPage';
import MachineQRPage from '../features/machineQR/MachineQRPage';

// Route-level permission guard driven by backend permissions in AuthContext
const PermissionRoute = ({
  permission,
  anyPermissions,
  allowedRoles,
  excludedRoles,
  children,
}) => {
  const { activeRole, hasPermission } = useAuth();
  const navigate = useNavigate();

  const normalizedRole = String(activeRole || '').trim().toLowerCase();
  const isRoleExcluded =
    Array.isArray(excludedRoles) &&
    excludedRoles.some((r) => String(r).trim().toLowerCase() === normalizedRole);
  const isRoleAllowed =
    Array.isArray(allowedRoles) &&
    allowedRoles.some((r) => String(r).trim().toLowerCase() === normalizedRole);

  const isAllowed =
    !isRoleExcluded &&
    (isRoleAllowed ||
      (Array.isArray(anyPermissions) && anyPermissions.length > 0
        ? anyPermissions.some((key) => hasPermission(key))
        : hasPermission(permission)));

  if (isAllowed) {
    return children;
  }

  return (
    <div className="bg-white rounded-2xl border border-[#edf1f7] p-10 text-center shadow-[0_2px_12px_rgba(15,23,42,0.03)] max-w-xl mx-auto mt-6">
      <div className="w-14 h-14 rounded-2xl bg-[#feeceb] text-[#b91c1c] flex items-center justify-center mx-auto mb-4">
        <ShieldAlert className="w-7 h-7" />
      </div>
      <h3 className="text-lg font-extrabold text-[#0f172a]">Access Restricted</h3>
      <p className="text-xs sm:text-sm text-[#64748b] mt-2 leading-relaxed">
        Your assigned role (<strong>{activeRole || 'Employee'}</strong>) does not have
        permission to view this page. Please contact an Administrator if you require
        access.
      </p>
      <button
        type="button"
        onClick={() => navigate('/dashboard')}
        className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] transition-all cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Dashboard</span>
      </button>
    </div>
  );
};

const InspectionHistoryRedirect = () => {
  const { search } = useLocation();
  const sourceParams = new URLSearchParams(search);
  const nextParams = new URLSearchParams();
  const machineId = sourceParams.get('machineId');
  if (machineId) {
    nextParams.set('machineId', machineId);
  }
  const qs = nextParams.toString();
  return (
    <Navigate
      to={qs ? `/maintenance/history?${qs}` : '/maintenance/history'}
      replace
    />
  );
};

const AppRoutes = () => (
  <Routes>
    {/* Public Login Routes */}
    <Route path="/" element={<Login />} />
    <Route path="/login" element={<Login />} />

    {/* Protected Dashboard Routes */}
    <Route element={<ProtectedRoute />}>
      <Route element={<DashboardLayout />}>
        <Route
          path="/dashboard"
          element={
            <PermissionRoute permission="dashboard.view">
              <Dashboard />
            </PermissionRoute>
          }
        />
        {/* Asset Management - Moulds Management */}
        <Route
          path="/assets/moulds"
          element={
            <PermissionRoute
              anyPermissions={['machines.view_status', 'inventory.view_tools']}
            >
              <MouldStatus />
            </PermissionRoute>
          }
        />
        <Route
          path="/assets/moulds/details"
          element={
            <PermissionRoute
              anyPermissions={['machines.view_status', 'inventory.view_tools']}
            >
              <MouldDetails />
            </PermissionRoute>
          }
        />
        <Route
          path="/assets/moulds/breakdowns"
          element={
            <PermissionRoute permission="breakdowns.view" excludedRoles={['Technician']}>
              <MouldBreakdownPage />
            </PermissionRoute>
          }
        />
        <Route
          path="/assets/moulds/rca"
          element={
            <PermissionRoute
              anyPermissions={['breakdowns.submit_rca', 'breakdowns.close']}
              excludedRoles={['Technician']}
            >
              <MouldRCAPage />
            </PermissionRoute>
          }
        />
        <Route
          path="/machines"
          element={
            <PermissionRoute permission="machines.view_status">
              <MachineStatus />
            </PermissionRoute>
          }
        />
        <Route
          path="/machines/details"
          element={
            <PermissionRoute permission="machines.view_status">
              <MachineDetails />
            </PermissionRoute>
          }
        />
        <Route
          path="/machines/:machineId"
          element={
            <PermissionRoute permission="machines.view_status">
              <MachineDetails />
            </PermissionRoute>
          }
        />
        <Route
          path="/machines/inspection-schedule"
          element={
            <PermissionRoute
              permission="inspections.view"
              allowedRoles={['Admin', 'Engineer', 'Technician']}
              excludedRoles={['Production Engineer']}
            >
              <Navigate to="/pm/calendar" replace />
            </PermissionRoute>
          }
        />
        <Route
          path="/machines/checksheet"
          element={
            <PermissionRoute
              permission="inspections.view"
              allowedRoles={['Admin', 'Engineer', 'Technician']}
              excludedRoles={['Production Engineer']}
            >
              <DailyChecksheet />
            </PermissionRoute>
          }
        />
        <Route
          path="/machines/inspection-history"
          element={
            <PermissionRoute
              permission="inspections.view"
              allowedRoles={['Admin', 'Engineer', 'Technician']}
              excludedRoles={['Production Engineer']}
            >
              <InspectionHistoryRedirect />
            </PermissionRoute>
          }
        />
        <Route
          path="/machines/pm-checksheet"
          element={
            <PermissionRoute
              permission="pm.view_calendar"
              allowedRoles={['Admin', 'Engineer', 'Technician']}
              excludedRoles={['Production Engineer']}
            >
              <PMChecksheet />
            </PermissionRoute>
          }
        />
        <Route
          path="/breakdowns"
          element={
            <PermissionRoute permission="breakdowns.view" excludedRoles={['Technician']}>
              <BreakdownManagement />
            </PermissionRoute>
          }
        />
        <Route
          path="/breakdowns/rca"
          element={
            <PermissionRoute
              anyPermissions={['breakdowns.submit_rca', 'breakdowns.close']}
              excludedRoles={['Technician']}
            >
              <RCAManagement />
            </PermissionRoute>
          }
        />
        <Route
          path="/breakdowns/rca/form"
          element={
            <PermissionRoute
              anyPermissions={['breakdowns.submit_rca', 'breakdowns.close']}
              excludedRoles={['Technician']}
            >
              <RCAForm />
            </PermissionRoute>
          }
        />
        <Route
          path="/breakdowns/rca/report"
          element={
            <PermissionRoute
              anyPermissions={['breakdowns.submit_rca', 'breakdowns.close']}
              excludedRoles={['Technician']}
            >
              <RCAReportView />
            </PermissionRoute>
          }
        />
        <Route
          path="/production"
          element={
            <PermissionRoute permission="production.view_monitoring">
              <ProductionMonitoring />
            </PermissionRoute>
          }
        />
        <Route
          path="/production/plan"
          element={
            <PermissionRoute permission="production.view_plan">
              <ProductionPlan />
            </PermissionRoute>
          }
        />
        <Route
          path="/pm/calendar"
          element={
            <PermissionRoute
              anyPermissions={['pm.view_calendar', 'inspections.view']}
              allowedRoles={['Admin', 'Engineer', 'Technician']}
              excludedRoles={['Production Engineer']}
            >
              <PMCalendar />
            </PermissionRoute>
          }
        />
        <Route
          path="/pm/checklist"
          element={
            <PermissionRoute
              permission="pm.view_calendar"
              allowedRoles={['Admin', 'Engineer', 'Technician']}
              excludedRoles={['Production Engineer']}
            >
              <PMChecksheet />
            </PermissionRoute>
          }
        />
        <Route
          path="/maintenance/history"
          element={
            <PermissionRoute
              anyPermissions={['inspections.view', 'pm.view_history']}
              allowedRoles={['Admin', 'Engineer', 'Technician']}
              excludedRoles={['Production Engineer']}
            >
              <MaintenanceHistory />
            </PermissionRoute>
          }
        />
        <Route
          path="/pm/history"
          element={
            <PermissionRoute
              permission="pm.view_history"
              allowedRoles={['Admin', 'Engineer', 'Technician']}
              excludedRoles={['Production Engineer']}
            >
              <Navigate to="/maintenance/history" replace />
            </PermissionRoute>
          }
        />
        <Route
          path="/inventory/spare-parts"
          element={
            <PermissionRoute permission="inventory.view_spare_parts">
              <SparePartsInventory />
            </PermissionRoute>
          }
        />
        <Route
          path="/inventory/tools"
          element={
            <PermissionRoute permission="inventory.view_tools">
              <ToolManagement />
            </PermissionRoute>
          }
        />
        <Route
          path="/inventory/tools/details"
          element={
            <PermissionRoute permission="inventory.view_tools">
              <ToolDetails />
            </PermissionRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <PermissionRoute permission="admin.manage_users">
              <UserManagement />
            </PermissionRoute>
          }
        />
        <Route
          path="/admin/roles"
          element={
            <PermissionRoute permission="admin.manage_roles">
              <RolesPermissions />
            </PermissionRoute>
          }
        />
        <Route
          path="/machine-qr"
          element={
            <PermissionRoute
              allowedRoles={['Admin', 'Engineer', 'Maintenance Engineer', 'Technician']}
            >
              <MachineQRPage />
            </PermissionRoute>
          }
        />
      </Route>
    </Route>

    {/* Fallback 404 Route */}
    <Route path="*" element={<NotFound />} />
  </Routes>
);

export default AppRoutes;
