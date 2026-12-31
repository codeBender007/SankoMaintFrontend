import { Navigate, Route, Routes } from 'react-router-dom';
import MouldsLayout from '../layout/MouldsLayout';
import MouldsPlaceholderPage from '../dashboard/MouldsPlaceholderPage';
import MouldBreakdownManagement from '../breakdowns/MouldBreakdownManagement';
import MouldRCAManagement from '../breakdowns/MouldRCAManagement';
import MouldSparePartsInventory from '../inventory/MouldSparePartsInventory';
import MouldPMCalendar from '../maintenance/MouldPMCalendar';
import MouldDailyChecksheet from '../maintenance/MouldDailyChecksheet';
import MouldPMChecksheet from '../maintenance/MouldPMChecksheet';
import MouldPMHistory from '../maintenance/MouldPMHistory';
import MouldDetails from '../moulds/MouldDetails';
import MouldStatus from '../moulds/MouldStatus';

const MouldsRoutes = () => (
  <Routes>
    <Route element={<MouldsLayout />}>
      <Route index element={<Navigate to="/moulds/dashboard" replace />} />
      <Route
        path="dashboard"
        element={<MouldsPlaceholderPage title="Dashboard" />}
      />
      <Route path="status" element={<MouldStatus />} />
      <Route path="history/:mouldId" element={<MouldDetails />} />
      <Route path="details" element={<MouldDetails />} />
      <Route path="breakdowns" element={<MouldBreakdownManagement />} />
      <Route path="breakdowns/rca" element={<MouldRCAManagement />} />
      <Route path="rca" element={<MouldRCAManagement />} />
      <Route
        path="production/plan"
        element={<MouldsPlaceholderPage title="Production Plan" />}
      />
      <Route
        path="production"
        element={<MouldsPlaceholderPage title="Production Monitoring" />}
      />
      <Route path="pm/calendar" element={<MouldPMCalendar />} />
      <Route path="pm/daily-checksheet" element={<MouldDailyChecksheet />} />
      <Route path="pm/checksheet" element={<MouldPMChecksheet />} />
      <Route path="maintenance/history" element={<MouldPMHistory />} />
      <Route
        path="inventory/spare-parts"
        element={<MouldSparePartsInventory />}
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
