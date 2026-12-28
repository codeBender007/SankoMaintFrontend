import { Navigate, Route, Routes } from 'react-router-dom';
import MouldsLayout from '../layout/MouldsLayout';
import MouldsPlaceholderPage from '../dashboard/MouldsPlaceholderPage';

const MouldsRoutes = () => (
  <Routes>
    <Route element={<MouldsLayout />}>
      <Route index element={<Navigate to="/moulds/dashboard" replace />} />
      <Route
        path="dashboard"
        element={<MouldsPlaceholderPage title="Dashboard" />}
      />
      <Route
        path="status"
        element={<MouldsPlaceholderPage title="Mould Status" />}
      />
      <Route
        path="details"
        element={<MouldsPlaceholderPage title="Mould Details" />}
      />
      <Route
        path="breakdowns"
        element={<MouldsPlaceholderPage title="Breakdown Management" />}
      />
      <Route
        path="breakdowns/rca"
        element={<MouldsPlaceholderPage title="RCA Management" />}
      />
      <Route
        path="production/plan"
        element={<MouldsPlaceholderPage title="Production Plan" />}
      />
      <Route
        path="production"
        element={<MouldsPlaceholderPage title="Production Monitoring" />}
      />
      <Route
        path="pm/calendar"
        element={<MouldsPlaceholderPage title="Schedule Maintenance" />}
      />
      <Route
        path="maintenance/history"
        element={<MouldsPlaceholderPage title="Maintenance History" />}
      />
      <Route
        path="inventory/spare-parts"
        element={<MouldsPlaceholderPage title="Spare Parts Inventory" />}
      />
      <Route
        path="admin/users"
        element={<MouldsPlaceholderPage title="User Management" />}
      />
      <Route
        path="admin/roles"
        element={<MouldsPlaceholderPage title="Roles & Permissions" />}
      />
      <Route
        path="mould-qr"
        element={<MouldsPlaceholderPage title="QR Code" />}
      />
      <Route path="*" element={<Navigate to="/moulds/dashboard" replace />} />
    </Route>
  </Routes>
);

export default MouldsRoutes;
