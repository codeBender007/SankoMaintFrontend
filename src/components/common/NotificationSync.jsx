import { useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  normalizeNotificationRole,
  useNotifications,
} from '../../context/NotificationContext';
import { useMaintenance } from '../../context/MaintenanceContext';
import { useBreakdowns } from '../../context/BreakdownContext';
import { useMachines } from '../../context/MachineContext';

/**
 * Syncs existing frontend workflow state into deduplicated, role-scoped
 * bell notifications without showing popups on navigation or page refresh.
 */
const NotificationSync = () => {
  const { isAuthenticated, activeRole, user } = useAuth();
  const { notify } = useNotifications();
  const { pmTasks = [] } = useMaintenance();
  const { breakdowns = [], rcaReports = [] } = useBreakdowns();
  const { machines = [], inspectionTasks = [] } = useMachines();

  useEffect(() => {
    if (!isAuthenticated) return;
    const role = normalizeNotificationRole(activeRole || user?.role || '');
    if (!role) return;

    if (role === 'Admin') {
      pmTasks
        .filter(
          (t) =>
            t.status === 'Pending Admin Approval' ||
            t.status === 'Failed / Pending Admin Review'
        )
        .slice(0, 5)
        .forEach((t) => {
          notify({
            title: 'PM Awaiting Admin Approval',
            message: `${t.pmId} (${t.machineId}) is ready for Admin final approval.`,
            type: 'warning',
            roles: ['Admin'],
            route: `/machines/pm-checksheet?pmId=${encodeURIComponent(t.pmId)}`,
            eventKey: `sync:admin:pm-fail:${t.pmId}`,
            showToast: false,
          });
        });

      breakdowns
        .filter((b) => b.status === 'RCA Submitted' || b.status === 'Pending Closure')
        .slice(0, 5)
        .forEach((b) => {
          notify({
            title: 'Breakdown Awaiting Closure',
            message: `${b.breakdownId} on ${b.machineId || b.machineName || 'Machine'} is awaiting closure.`,
            type: 'warning',
            roles: ['Admin'],
            route: '/breakdowns',
            eventKey: `sync:admin:bd-close:${b.breakdownId}`,
            showToast: false,
          });
        });

      rcaReports
        .filter((r) => r.status === 'Submitted' || r.status === 'Pending Review')
        .slice(0, 5)
        .forEach((r) => {
          notify({
            title: 'RCA Submitted for Review',
            message: `${r.rcaId} for breakdown ${r.breakdownId} has been submitted.`,
            type: 'info',
            roles: ['Admin'],
            route: '/breakdowns/rca',
            eventKey: `sync:admin:rca:${r.rcaId}`,
            showToast: false,
          });
        });
    }

    if (role === 'Engineer') {
      breakdowns
        .filter((b) => b.status === 'Open' || b.status === 'In Progress')
        .slice(0, 5)
        .forEach((b) => {
          notify({
            title: 'Active Breakdown',
            message: `${b.breakdownId} on ${b.machineId || b.machineName || 'Machine'} is ${b.status}.`,
            type: 'warning',
            roles: ['Engineer'],
            route: '/breakdowns',
            eventKey: `sync:eng:bd:${b.breakdownId}:${b.status}`,
            showToast: false,
          });
        });

      breakdowns
        .filter((b) => b.status === 'Open' || b.status === 'RCA Pending')
        .slice(0, 5)
        .forEach((b) => {
          notify({
            title: 'RCA Required',
            message: `Root Cause Analysis required for ${b.breakdownId} (${b.machineId || 'Machine'}).`,
            type: 'info',
            roles: ['Engineer'],
            route: '/breakdowns/rca',
            eventKey: `sync:eng:rca-req:${b.breakdownId}`,
            showToast: false,
          });
        });

      pmTasks
        .filter((t) => t.status === 'Scheduled' || t.status === 'In Progress')
        .slice(0, 3)
        .forEach((t) => {
          notify({
            title: 'Scheduled PM Task',
            message: `${t.pmId} (${t.machineId} • ${t.frequency}) scheduled for ${t.scheduledDate}.`,
            type: 'info',
            roles: ['Engineer'],
            route: '/pm/calendar',
            eventKey: `sync:eng:pm:${t.pmId}`,
            showToast: false,
          });
        });
    }

    if (role === 'Technician') {
      inspectionTasks
        .filter((t) => t.status === 'Overdue')
        .slice(0, 5)
        .forEach((t) => {
          notify({
            title: 'Overdue Machine Inspection',
            message: `${t.machineId} (${t.frequency}) inspection was due on ${t.scheduledDueDate}.`,
            type: 'error',
            roles: ['Technician'],
            route: '/pm/calendar?tab=inspection',
            eventKey: `sync:tech:insp-overdue:${t.taskId}`,
            showToast: false,
          });
        });

      inspectionTasks
        .filter((t) => t.status === 'Pending' || t.status === 'In Progress')
        .slice(0, 4)
        .forEach((t) => {
          notify({
            title: 'Assigned Machine Inspection',
            message: `${t.machineId} (${t.frequency}) inspection due ${t.scheduledDueDate}.`,
            type: 'info',
            roles: ['Technician'],
            route: '/pm/calendar?tab=inspection',
            eventKey: `sync:tech:insp:${t.taskId}`,
            showToast: false,
          });
        });

      pmTasks
        .filter((t) => t.status === 'Scheduled' || t.status === 'In Progress')
        .slice(0, 4)
        .forEach((t) => {
          notify({
            title: 'Assigned PM Task',
            message: `${t.pmId} (${t.machineId} • ${t.frequency}) scheduled for ${t.scheduledDate}.`,
            type: 'info',
            roles: ['Technician'],
            route: '/pm/calendar',
            eventKey: `sync:tech:pm:${t.pmId}`,
            showToast: false,
          });
        });
    }

    if (role === 'Production Engineer') {
      machines
        .filter(
          (m) =>
            m.status === 'Breakdown' ||
            m.status === 'Under Maintenance' ||
            m.status === 'Down'
        )
        .slice(0, 5)
        .forEach((m) => {
          notify({
            title: 'Machine Status Alert',
            message: `${m.machineId} (${m.machineName || m.equipmentType || 'Machine'}) is currently ${m.status}.`,
            type: 'warning',
            roles: ['Production Engineer'],
            route: '/machines',
            eventKey: `sync:pe:machine:${m.machineId}:${m.status}`,
            showToast: false,
          });
        });
    }
  }, [
    isAuthenticated,
    activeRole,
    user?.role,
    pmTasks,
    breakdowns,
    rcaReports,
    machines,
    inspectionTasks,
    notify,
  ]);

  return null;
};

export default NotificationSync;
