// Maps real backend permission keys into logical Module -> Page -> Permissions groups
// without altering or inventing any backend permission keys.

const PAGE_METADATA_BY_MODULE = {
  dashboard: [
    {
      pageKey: 'dashboard-overview',
      pageName: 'Dashboard Overview',
      match: (key) => key.startsWith('dashboard.'),
    },
  ],
  'machine-management': [
    {
      pageKey: 'machine-status',
      pageName: 'Machine Status',
      match: (key) => key.startsWith('machines.'),
    },
    {
      pageKey: 'machine-inspection',
      pageName: 'Machine Inspection',
      match: (key) => key.startsWith('inspections.'),
    },
    {
      pageKey: 'breakdown-management',
      pageName: 'Breakdown Management',
      match: (key) =>
        key === 'breakdowns.view' ||
        key === 'breakdowns.report' ||
        key === 'breakdowns.assign_engineer',
    },
    {
      pageKey: 'rca-management',
      pageName: 'RCA Management',
      match: (key) =>
        key === 'breakdowns.submit_rca' || key === 'breakdowns.close',
    },
  ],
  production: [
    {
      pageKey: 'production-plan',
      pageName: 'Production Plan',
      match: (key) =>
        key === 'production.view_plan' ||
        key === 'production.create_plan' ||
        key === 'production.edit_plan',
    },
    {
      pageKey: 'production-monitoring',
      pageName: 'Production Monitoring',
      match: (key) =>
        key === 'production.view_monitoring' ||
        key === 'production.update_data',
    },
  ],
  'preventive-maintenance': [
    {
      pageKey: 'maintenance-calendar',
      pageName: 'Maintenance Calendar',
      match: (key) =>
        key === 'pm.view_calendar' ||
        key === 'pm.schedule' ||
        key === 'pm.edit_schedule',
    },
    {
      pageKey: 'pm-checksheet',
      pageName: 'PM Checksheet',
      match: (key) =>
        key === 'pm.fill_checklist' ||
        key === 'pm.submit_checklist' ||
        key === 'pm.review_checklist' ||
        key === 'pm.approve_checklist' ||
        key === 'pm.reject_checklist',
    },
    {
      pageKey: 'maintenance-history',
      pageName: 'Maintenance History',
      match: (key) => key === 'pm.view_history',
    },
  ],
  'inventory-management': [
    {
      pageKey: 'spare-parts',
      pageName: 'Spare Parts Inventory',
      match: (key) =>
        key === 'inventory.view_spare_parts' ||
        key === 'inventory.add_spare_parts' ||
        key === 'inventory.edit_spare_parts' ||
        key === 'inventory.update_stock',
    },
    {
      pageKey: 'tool-management',
      pageName: 'Tool Management',
      match: (key) =>
        key === 'inventory.view_tools' ||
        key === 'inventory.add_tool' ||
        key === 'inventory.edit_tool' ||
        key === 'inventory.issue_return_tool',
    },
  ],
  administration: [
    {
      pageKey: 'user-management',
      pageName: 'User Management',
      match: (key) => key === 'admin.manage_users',
    },
    {
      pageKey: 'roles-permissions',
      pageName: 'Roles & Permissions',
      match: (key) => key === 'admin.manage_roles',
    },
  ],
};

/**
 * Group backend permissionModules into Module -> Page -> Permissions.
 * Preserves every existing backend permission key with a General fallback.
 */
export const buildPermissionTree = (permissionModules = []) => {
  return permissionModules.map((mod) => {
    const pageDefs = PAGE_METADATA_BY_MODULE[mod.id] || [];
    const pagesMap = new Map();

    for (const def of pageDefs) {
      pagesMap.set(def.pageKey, {
        pageKey: def.pageKey,
        pageName: def.pageName,
        permissions: [],
      });
    }

    const unmatched = [];
    for (const perm of mod.permissions || []) {
      const matchedDef = pageDefs.find((def) => def.match(perm.key));
      if (matchedDef) {
        pagesMap.get(matchedDef.pageKey).permissions.push(perm);
      } else {
        unmatched.push(perm);
      }
    }

    const pages = Array.from(pagesMap.values()).filter(
      (p) => p.permissions.length > 0
    );

    if (unmatched.length > 0) {
      pages.push({
        pageKey: `${mod.id}-general`,
        pageName: `${mod.name} (General)`,
        permissions: unmatched,
      });
    }

    return {
      id: mod.id,
      name: mod.name,
      permissions: mod.permissions || [],
      pages,
    };
  });
};

