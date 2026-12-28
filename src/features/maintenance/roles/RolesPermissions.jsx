import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Shield,
  Users,
  Plus,
  Edit3,
  Eye,
  Lock,
  Check,
  Trash2,
  ShieldCheck,
  RefreshCw,
  AlertCircle,
  Loader2,
  ChevronDown,
  ChevronRight,
  Layers,
  FileText,
} from 'lucide-react';
import {
  getRoles,
  getPermissionCatalog,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
} from './roleService';
import { buildPermissionTree } from './roleHierarchyHelper';
import { useNotifications } from '../../../context/NotificationContext';
import { useAuth } from '../../../context/AuthContext';
import Modal from '../../../components/common/Modal';

const ESSENTIAL_ADMIN_PERMISSIONS = [
  'dashboard.view',
  'admin.manage_users',
  'admin.manage_roles',
];

const formatApiError = (error, fallbackMessage) => {
  if (error?.statusCode === 401) {
    return 'Your session has expired. Please sign in again.';
  }
  if (error?.statusCode === 403) {
    return (
      error?.message ||
      'You do not have permission to manage roles and permissions.'
    );
  }
  return error?.message || fallbackMessage;
};

const roleAccentStyle = (roleName) => {
  switch (roleName) {
    case 'Admin':
      return {
        iconBg: 'bg-[#eef4ff] text-[#0c1bd6]',
        badge: 'bg-[#eef4ff] text-[#0c1bd6]',
      };
    case 'Engineer':
      return {
        iconBg: 'bg-[#f3eefe] text-[#7c3aed]',
        badge: 'bg-[#f3eefe] text-[#7c3aed]',
      };
    case 'Technician':
      return {
        iconBg: 'bg-[#fff4e5] text-[#ea580c]',
        badge: 'bg-[#fff4e5] text-[#c2410c]',
      };
    case 'Production Engineer':
      return {
        iconBg: 'bg-[#e8f8ef] text-[#16a34a]',
        badge: 'bg-[#e8f8ef] text-[#15803d]',
      };
    default:
      return {
        iconBg: 'bg-[#f1f5f9] text-[#334155]',
        badge: 'bg-[#f1f5f9] text-[#475569]',
      };
  }
};

const RolesPermissions = () => {
  const { hasPermission } = useAuth();
  const { notify } = useNotifications();
  const canManageRoles = hasPermission('admin.manage_roles');

  // Live backend state
  const [roles, setRoles] = useState([]);
  const [permissionModules, setPermissionModules] = useState([]);
  const [totalPermissions, setTotalPermissions] = useState(0);
  const [isLoading, setIsLoading] = useState(() => canManageRoles);
  const [pageError, setPageError] = useState('');
  const [collapsedModuleIds, setCollapsedModuleIds] = useState({});
  const [collapsedPageKeys, setCollapsedPageKeys] = useState({});

  const permissionTree = useMemo(
    () => buildPermissionTree(permissionModules),
    [permissionModules]
  );

  const toggleModuleCollapse = (moduleId) => {
    setCollapsedModuleIds((prev) => ({ ...prev, [moduleId]: !prev[moduleId] }));
  };

  const togglePageCollapse = (pageKey) => {
    setCollapsedPageKeys((prev) => ({ ...prev, [pageKey]: !prev[pageKey] }));
  };

  // View Permissions Modal State
  const [viewingRole, setViewingRole] = useState(null);
  const [isLoadingViewRole, setIsLoadingViewRole] = useState(false);
  const [viewError, setViewError] = useState('');
  const viewRequestRef = useRef(0);

  // Add / Edit Role Modal State
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState('add'); // 'add' | 'edit'
  const [editingRole, setEditingRole] = useState(null);
  const [isLoadingEditRole, setIsLoadingEditRole] = useState(false);
  const [roleForm, setRoleForm] = useState({
    name: '',
    description: '',
    permissions: [],
  });
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const editRequestRef = useRef(0);

  // Confirmation Modal State (shown before saving permission changes)
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);

  // Delete Confirmation Modal State
  const [deletingRole, setDeletingRole] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchRolesAndCatalog = useCallback(async () => {
    const [fetchedRoles, catalog] = await Promise.all([
      getRoles(),
      getPermissionCatalog(),
    ]);
    return { fetchedRoles, catalog };
  }, []);

  const handleRetryLoad = async () => {
    if (!canManageRoles) return;

    setIsLoading(true);
    setPageError('');

    try {
      const { fetchedRoles, catalog } = await fetchRolesAndCatalog();
      setRoles(fetchedRoles);
      setPermissionModules(catalog.modules);
      setTotalPermissions(catalog.totalPermissions);
    } catch (error) {
      setPageError(
        formatApiError(error, 'Failed to load roles and permission catalog.')
      );
    } finally {
      setIsLoading(false);
    }
  };

  const refreshRolesList = useCallback(async () => {
    const fetchedRoles = await getRoles();
    setRoles(fetchedRoles);
  }, []);

  useEffect(() => {
    if (!canManageRoles) {
      return undefined;
    }

    let isMounted = true;

    const loadInitialData = async () => {
      try {
        const { fetchedRoles, catalog } = await fetchRolesAndCatalog();
        if (isMounted) {
          setRoles(fetchedRoles);
          setPermissionModules(catalog.modules);
          setTotalPermissions(catalog.totalPermissions);
          setPageError('');
        }
      } catch (error) {
        if (isMounted) {
          setPageError(
            formatApiError(
              error,
              'Failed to load roles and permission catalog.'
            )
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    loadInitialData();

    return () => {
      isMounted = false;
    };
  }, [canManageRoles, fetchRolesAndCatalog]);

  const isEditingProtected =
    editorMode === 'edit' && Boolean(editingRole?.isProtected);
  const isEditingDefault =
    editorMode === 'edit' && Boolean(editingRole?.isDefault);
  const isNameLocked = isEditingProtected || isEditingDefault;

  const handleOpenViewModal = async (role) => {
    const requestId = ++viewRequestRef.current;
    setViewingRole(role);
    setViewError('');
    setIsLoadingViewRole(true);

    try {
      const freshRole = await getRoleById(role.roleId);
      if (viewRequestRef.current === requestId && freshRole) {
        setViewingRole(freshRole);
      }
    } catch (error) {
      if (viewRequestRef.current === requestId) {
        setViewError(
          formatApiError(error, 'Failed to refresh role permissions.')
        );
      }
    } finally {
      if (viewRequestRef.current === requestId) {
        setIsLoadingViewRole(false);
      }
    }
  };

  const handleCloseViewModal = () => {
    viewRequestRef.current += 1;
    setViewingRole(null);
    setViewError('');
    setIsLoadingViewRole(false);
  };

  const handleOpenAddModal = () => {
    editRequestRef.current += 1;
    setEditorMode('add');
    setEditingRole(null);
    setIsLoadingEditRole(false);
    setFormError('');
    setRoleForm({
      name: '',
      description: '',
      permissions: ['dashboard.view'],
    });
    setIsEditorOpen(true);
  };

  const handleOpenEditModal = async (role) => {
    const requestId = ++editRequestRef.current;
    setEditorMode('edit');
    setEditingRole(role);
    setFormError('');
    setRoleForm({
      name: role.name,
      description: role.description,
      permissions: [...role.permissions],
    });
    setIsEditorOpen(true);
    setIsLoadingEditRole(true);

    try {
      const freshRole = await getRoleById(role.roleId);
      if (editRequestRef.current === requestId && freshRole) {
        setEditingRole(freshRole);
        setRoleForm({
          name: freshRole.name,
          description: freshRole.description,
          permissions: [...freshRole.permissions],
        });
      }
    } catch (error) {
      if (editRequestRef.current === requestId) {
        setFormError(
          formatApiError(error, 'Failed to load latest role details.')
        );
      }
    } finally {
      if (editRequestRef.current === requestId) {
        setIsLoadingEditRole(false);
      }
    }
  };

  const handleCloseEditorModal = () => {
    if (isSaving) return;
    editRequestRef.current += 1;
    setIsEditorOpen(false);
    setIsConfirmOpen(false);
    setIsLoadingEditRole(false);
    setFormError('');
  };

  const handleTogglePermission = (permKey) => {
    if (isEditingProtected && ESSENTIAL_ADMIN_PERMISSIONS.includes(permKey)) {
      return;
    }

    setRoleForm((prev) => {
      const exists = prev.permissions.includes(permKey);
      return {
        ...prev,
        permissions: exists
          ? prev.permissions.filter((k) => k !== permKey)
          : [...prev.permissions, permKey],
      };
    });
  };

  const handleToggleModuleAll = (modulePermissions) => {
    const moduleKeys = modulePermissions.map((p) => p.key);
    const toggleableKeys = isEditingProtected
      ? moduleKeys.filter((k) => !ESSENTIAL_ADMIN_PERMISSIONS.includes(k))
      : moduleKeys;

    if (toggleableKeys.length === 0) return;

    const allToggleableSelected = toggleableKeys.every((k) =>
      roleForm.permissions.includes(k)
    );

    setRoleForm((prev) => ({
      ...prev,
      permissions: allToggleableSelected
        ? prev.permissions.filter((k) => !toggleableKeys.includes(k))
        : Array.from(new Set([...prev.permissions, ...toggleableKeys])),
    }));
  };

  const handleEditorFormSubmit = async (e) => {
    e.preventDefault();
    if (isSaving || isLoadingEditRole) return;
    setFormError('');

    const trimmedName = roleForm.name.trim();
    const trimmedDescription = roleForm.description.trim();

    if (!trimmedName) {
      setFormError('Role Name is required.');
      return;
    }

    if (!trimmedDescription) {
      setFormError('Role Description is required.');
      return;
    }

    const duplicate = roles.some(
      (r) =>
        r.name.toLowerCase() === trimmedName.toLowerCase() &&
        r.roleId !== editingRole?.roleId
    );
    if (duplicate) {
      setFormError('A role with this name already exists.');
      return;
    }

    if (editorMode === 'edit') {
      // Show confirmation before saving permission changes
      setIsConfirmOpen(true);
      return;
    }

    // Create new custom role via POST /api/roles
    setIsSaving(true);
    try {
      const response = await createRole({
        roleName: trimmedName,
        description: trimmedDescription,
        permissions: roleForm.permissions,
      });

      await refreshRolesList();
      setIsEditorOpen(false);
      notify({
        type: 'success',
        title: 'Role Created',
        message:
          response?.message || `Role "${trimmedName}" created successfully.`,
        route: '/admin/roles',
      });
    } catch (error) {
      setFormError(formatApiError(error, 'Failed to create role.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmSaveEdit = async () => {
    if (!editingRole || isSaving) return;

    const trimmedName = roleForm.name.trim();
    const trimmedDescription = roleForm.description.trim();
    const payload = isNameLocked
      ? {
        description: trimmedDescription,
        permissions: roleForm.permissions,
      }
      : {
        roleName: trimmedName,
        description: trimmedDescription,
        permissions: roleForm.permissions,
      };

    setIsSaving(true);
    setFormError('');

    try {
      const response = await updateRole(editingRole.roleId, payload);
      await refreshRolesList();
      setIsConfirmOpen(false);
      setIsEditorOpen(false);
      notify({
        type: 'success',
        title: 'Role Updated',
        message:
          response?.message ||
          `Role "${isNameLocked ? editingRole.name : trimmedName}" updated successfully.`,
        route: '/admin/roles',
      });
    } catch (error) {
      setIsConfirmOpen(false);
      setFormError(formatApiError(error, 'Failed to update role.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleOpenDeleteModal = (role) => {
    if (role.isProtected || role.isDefault) return;
    setDeletingRole(role);
    setDeleteError('');
  };

  const handleCloseDeleteModal = () => {
    if (isDeleting) return;
    setDeletingRole(null);
    setDeleteError('');
  };

  const handleConfirmDeleteRole = async () => {
    if (!deletingRole || isDeleting) return;

    setIsDeleting(true);
    setDeleteError('');

    try {
      const response = await deleteRole(deletingRole.roleId);
      await refreshRolesList();
      notify({
        type: 'success',
        title: 'Role Deleted',
        message:
          response?.message ||
          `Role "${deletingRole.name}" deleted successfully.`,
        route: '/admin/roles',
      });
      setDeletingRole(null);
    } catch (error) {
      setDeleteError(formatApiError(error, 'Failed to delete role.'));
    } finally {
      setIsDeleting(false);
    }
  };

  const renderPermissionMatrix = ({
    selectedPermissions,
    readOnly = false,
    lockedKeys = [],
  }) => {
    if (permissionTree.length === 0) {
      return (
        <div className="p-6 rounded-xl border border-[#edf1f7] bg-[#f8fafc] text-center text-xs text-[#64748b]">
          No permissions available in the catalog.
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {permissionTree.map((mod) => {
          const modKeys = mod.permissions.map((p) => p.key);
          const enabledInMod = modKeys.filter((k) =>
            selectedPermissions.includes(k)
          ).length;
          const toggleableModKeys = modKeys.filter(
            (k) => !lockedKeys.includes(k)
          );
          const allModToggleableEnabled =
            toggleableModKeys.length > 0 &&
            toggleableModKeys.every((k) => selectedPermissions.includes(k));
          const isModExpanded = !collapsedModuleIds[mod.id];

          return (
            <div
              key={mod.id}
              className="rounded-xl border border-[#dbe4f0] bg-[#f8fafc] overflow-hidden"
            >
              {/* Module Header */}
              <div className="px-4 py-3 bg-[#eef4ff]/65 border-b border-[#dbe4f0] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggleModuleCollapse(mod.id)}
                  className="flex items-center gap-2 text-left cursor-pointer"
                >
                  {isModExpanded ? (
                    <ChevronDown className="w-4 h-4 text-[#0c1bd6] shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-[#0c1bd6] shrink-0" />
                  )}
                  <Layers className="w-4 h-4 text-[#0c1bd6] shrink-0" />
                  <span className="text-xs sm:text-[13px] font-extrabold text-[#0f172a]">
                    {mod.name}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-[#dbe4f0] text-[#0c1bd6] text-[10.5px] font-bold">
                    {enabledInMod} / {modKeys.length}
                  </span>
                </button>

                {!readOnly && toggleableModKeys.length > 0 && (
                  <button
                    type="button"
                    disabled={isSaving || isLoadingEditRole}
                    onClick={() => handleToggleModuleAll(mod.permissions)}
                    className="text-[11px] font-bold text-[#0c1bd6] hover:text-[#0915ad] disabled:opacity-50 cursor-pointer disabled:cursor-default shrink-0"
                  >
                    {allModToggleableEnabled ? 'Unselect All' : 'Select All'}
                  </button>
                )}
              </div>

              {/* Indented Pages inside Module */}
              {isModExpanded && (
                <div className="p-3.5 pl-5 sm:pl-6 space-y-3">
                  {mod.pages.map((page) => {
                    const pageKeys = page.permissions.map((p) => p.key);
                    const enabledInPage = pageKeys.filter((k) =>
                      selectedPermissions.includes(k)
                    ).length;
                    const toggleablePageKeys = pageKeys.filter(
                      (k) => !lockedKeys.includes(k)
                    );
                    const allPageToggleableEnabled =
                      toggleablePageKeys.length > 0 &&
                      toggleablePageKeys.every((k) =>
                        selectedPermissions.includes(k)
                      );
                    const isPageExpanded = !collapsedPageKeys[page.pageKey];

                    return (
                      <div
                        key={page.pageKey}
                        className="rounded-xl border border-[#e2e8f0] bg-white overflow-hidden"
                      >
                        {/* Page Sub-Header */}
                        <div className="px-3.5 py-2.5 bg-[#f8fafc] border-b border-[#edf1f7] flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => togglePageCollapse(page.pageKey)}
                            className="flex items-center gap-2 text-left cursor-pointer"
                          >
                            {isPageExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5 text-[#64748b] shrink-0" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-[#64748b] shrink-0" />
                            )}
                            <FileText className="w-3.5 h-3.5 text-[#475569] shrink-0" />
                            <span className="text-xs font-extrabold text-[#1e293b]">
                              {page.pageName}
                            </span>
                            <span className="text-[11px] font-semibold text-[#64748b]">
                              ({pageKeys.length} permission
                              {pageKeys.length === 1 ? '' : 's'} • {enabledInPage}{' '}
                              selected)
                            </span>
                          </button>

                          {!readOnly && toggleablePageKeys.length > 0 && (
                            <button
                              type="button"
                              disabled={isSaving || isLoadingEditRole}
                              onClick={() =>
                                handleToggleModuleAll(page.permissions)
                              }
                              className="text-[11px] font-bold text-[#0c1bd6] hover:text-[#0915ad] disabled:opacity-50 cursor-pointer disabled:cursor-default shrink-0"
                            >
                              {allPageToggleableEnabled
                                ? 'Unselect Page'
                                : 'Select All Page'}
                            </button>
                          )}
                        </div>

                        {/* Individual Permission Checkboxes inside Page */}
                        {isPageExpanded && (
                          <div className="p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {page.permissions.map((perm) => {
                              const isChecked = selectedPermissions.includes(
                                perm.key
                              );
                              const isKeyLocked = lockedKeys.includes(perm.key);
                              const isDisabled =
                                readOnly ||
                                isKeyLocked ||
                                isSaving ||
                                isLoadingEditRole;

                              return (
                                <label
                                  key={perm.key}
                                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${isChecked
                                    ? 'bg-[#eef4ff]/50 border-[#0c1bd6]/30 text-[#0f172a]'
                                    : 'bg-white border-[#edf1f7] text-[#64748b]'
                                    } ${isDisabled ? 'cursor-default' : 'cursor-pointer hover:border-[#0c1bd6]/50'}`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={isChecked}
                                    disabled={isDisabled}
                                    onChange={() =>
                                      handleTogglePermission(perm.key)
                                    }
                                    className="w-4 h-4 rounded border-[#cbd5e1] text-[#0c1bd6] focus:ring-[#0c1bd6]/20 disabled:opacity-75 cursor-pointer disabled:cursor-default"
                                  />
                                  <span className="leading-tight flex-1">
                                    {perm.label}
                                  </span>
                                  {isKeyLocked && (
                                    <Lock
                                      className="w-3 h-3 text-[#0c1bd6] shrink-0"
                                      title="Essential Admin permission"
                                    />
                                  )}
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  if (!canManageRoles) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-8 text-center shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
        <div className="w-12 h-12 rounded-2xl bg-[#feeceb] text-[#dc2626] flex items-center justify-center mx-auto mb-3">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="text-base font-extrabold text-[#0f172a]">
          Access Restricted
        </h2>
        <p className="text-xs font-medium text-[#64748b] mt-1 max-w-md mx-auto">
          You do not have permission to view or manage Roles &amp; Permissions.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Compact Toolbar (Add New Role) */}
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-[#64748b]">
          Manage role-based access and permissions across all modules.
        </span>
        <button
          type="button"
          onClick={handleOpenAddModal}
          disabled={isLoading || Boolean(pageError)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] disabled:opacity-60 text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] transition-all cursor-pointer disabled:cursor-not-allowed shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Role</span>
        </button>
      </div>

      {/* Loading / Error / Empty / Role Cards Grid */}
      {isLoading ? (
        <section className="bg-white rounded-2xl border border-[#edf1f7] p-10 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col items-center justify-center gap-3 text-xs text-[#64748b]">
          <Loader2 className="w-6 h-6 text-[#0c1bd6] animate-spin" />
          <span className="font-semibold">
            Loading roles and permission catalog...
          </span>
        </section>
      ) : pageError ? (
        <section className="bg-white rounded-2xl border border-[#fecaca] p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#feeceb] text-[#dc2626] flex items-center justify-center shrink-0">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#0f172a]">
                Unable to Load Roles &amp; Permissions
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                {pageError}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRetryLoad}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </section>
      ) : roles.length === 0 ? (
        <section className="bg-white rounded-2xl border border-[#edf1f7] p-10 text-center shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
          <div className="w-11 h-11 rounded-2xl bg-[#f1f5f9] text-[#475569] flex items-center justify-center mx-auto mb-3">
            <Shield className="w-5 h-5" />
          </div>
          <h3 className="text-sm font-extrabold text-[#0f172a]">
            No Roles Found
          </h3>
          <p className="text-xs font-medium text-[#64748b] mt-1">
            Create a new role to begin assigning module permissions.
          </p>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {roles.map((role) => {
            const accent = roleAccentStyle(role.name);
            const assignedUsers = role.userCount;
            const totalPerms = totalPermissions;

            return (
              <div
                key={role.roleId}
                className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] hover:shadow-[0_8px_20px_rgba(15,23,42,0.06)] transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-11 h-11 rounded-2xl ${accent.iconBg} flex items-center justify-center shrink-0`}
                    >
                      {role.isProtected ? (
                        <ShieldCheck className="w-5 h-5" />
                      ) : (
                        <Shield className="w-5 h-5" />
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {role.isProtected ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#eef4ff] text-[#0c1bd6] text-[10.5px] font-bold">
                          <Lock className="w-3 h-3" />
                          {totalPerms > 0 &&
                            role.permissions.length === totalPerms
                            ? 'Full Access'
                            : 'Protected'}
                        </span>
                      ) : role.isDefault ? (
                        <span className="px-2.5 py-1 rounded-full bg-[#f3f6fb] text-[#475569] text-[10.5px] font-bold">
                          Default Role
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenDeleteModal(role)}
                          title="Delete custom role"
                          className="p-1.5 rounded-lg text-[#dc2626] hover:bg-[#feeceb] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-base font-extrabold text-[#0f172a]">
                      {role.name}
                    </h3>
                    <p className="text-xs font-medium text-[#64748b] mt-1 leading-relaxed">
                      {role.description}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[#f1f5f9] flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#475569]">
                      <Users className="w-3.5 h-3.5 text-[#0c1bd6]" />
                      <span>
                        {assignedUsers} Assigned{' '}
                        {assignedUsers === 1 ? 'User' : 'Users'}
                      </span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${accent.badge}`}
                    >
                      {role.permissions.length}/{totalPerms}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleOpenViewModal(role)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#f3f6fb] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Permissions</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEditModal(role)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-all cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Role</span>
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Role Workflow Summary Reference */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] p-5 sm:p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
        <div className="pb-4 mb-4 border-b border-[#f1f5f9]">
          <h3 className="text-base font-extrabold text-[#0f172a]">
            Access &amp; Approval Workflow Overview
          </h3>
          <p className="text-xs font-medium text-[#64748b] mt-0.5">
            How role permissions govern operational handoffs across plant modules
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7]">
            <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#fff4e5] text-[#c2410c] font-bold text-[11px]">
              Step 1 • Execution
            </span>
            <h4 className="font-extrabold text-[#0f172a] mt-2">
              Technician &amp; Production Engineer
            </h4>
            <p className="text-[#64748b] mt-1 leading-relaxed">
              Technicians fill and submit PM checklists and report faults; Production Engineers manage shift plans and report machine breakdowns.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7]">
            <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#f3eefe] text-[#7c3aed] font-bold text-[11px]">
              Step 2 • Review &amp; Approval
            </span>
            <h4 className="font-extrabold text-[#0f172a] mt-2">
              Maintenance Engineer
            </h4>
            <p className="text-[#64748b] mt-1 leading-relaxed">
              Engineers schedule PMs, review and approve/reject submitted PM checklists, submit breakdown RCA, and manage store inventory.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7]">
            <span className="inline-block px-2.5 py-0.5 rounded-md bg-[#eef4ff] text-[#0c1bd6] font-bold text-[11px]">
              Step 3 • Governance &amp; Closure
            </span>
            <h4 className="font-extrabold text-[#0f172a] mt-2">
              Plant Administrator
            </h4>
            <p className="text-[#64748b] mt-1 leading-relaxed">
              Admin has unrestricted access to all modules, closes verified breakdown records, and controls users and roles.
            </p>
          </div>
        </div>
      </section>

      {/* Modal 1: View Role Permissions (Read-Only Matrix) */}
      <Modal
        isOpen={Boolean(viewingRole)}
        onClose={handleCloseViewModal}
        maxWidth="max-w-4xl"
        scrollable
        headerContent={
          viewingRole && (
            <div className="flex items-center gap-3 flex-wrap">
              <span
                className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${roleAccentStyle(viewingRole.name).badge
                  }`}
              >
                {viewingRole.name}
              </span>
              <div>
                <h3 className="text-base font-extrabold text-[#0f172a]">
                  {viewingRole.name} — Role Permissions
                </h3>
                <p className="text-xs text-[#64748b]">
                  {viewingRole.permissions.length} of {totalPermissions}{' '}
                  permissions enabled • {viewingRole.userCount} assigned user(s)
                </p>
              </div>
            </div>
          )
        }
        footer={
          viewingRole && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const target = viewingRole;
                  handleCloseViewModal();
                  handleOpenEditModal(target);
                }}
                className="px-4 py-2 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-all cursor-pointer"
              >
                Edit Role
              </button>
              <button
                type="button"
                onClick={handleCloseViewModal}
                className="px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          )
        }
      >
        {viewingRole && (
          <div className="p-6 overflow-y-auto space-y-4">
            {viewError && (
              <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold">
                {viewError}
              </div>
            )}

            <p className="text-xs text-[#475569] bg-[#f4f7fb] p-3.5 rounded-xl leading-relaxed">
              {viewingRole.description}
            </p>

            {isLoadingViewRole ? (
              <div className="py-10 flex items-center justify-center gap-2 text-xs font-semibold text-[#64748b]">
                <Loader2 className="w-4 h-4 text-[#0c1bd6] animate-spin" />
                <span>Refreshing role permissions...</span>
              </div>
            ) : (
              renderPermissionMatrix({
                selectedPermissions: viewingRole.permissions,
                readOnly: true,
              })
            )}
          </div>
        )}
      </Modal>

      {/* Modal 2: Add New Role / Edit Role & Permissions */}
      <Modal
        isOpen={isEditorOpen}
        onClose={handleCloseEditorModal}
        maxWidth="max-w-4xl"
        scrollable
        title={
          editorMode === 'edit'
            ? `Edit Role & Permissions — ${roleForm.name}`
            : 'Add New Role'
        }
        subtitle={
          editorMode === 'edit'
            ? 'Modify role details and toggle module permissions below'
            : 'Define a custom role name, description, and module permissions'
        }
      >
        <form
          onSubmit={handleEditorFormSubmit}
          className="flex flex-col flex-1 min-h-0"
        >
          <div className="p-6 overflow-y-auto space-y-5 text-xs">
            {formError && (
              <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold">
                {formError}
              </div>
            )}

            {isEditingProtected && (
              <div className="p-3.5 rounded-xl bg-[#eef4ff] border border-[#dce7ff] text-[#0c1bd6] font-semibold flex items-center gap-2.5">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  This protected Admin role cannot be renamed or deleted, and its essential administration permissions remain locked.
                </span>
              </div>
            )}

            {isEditingDefault && !isEditingProtected && (
              <div className="p-3.5 rounded-xl bg-[#f3f6fb] border border-[#e2e8f0] text-[#475569] font-semibold flex items-center gap-2.5">
                <Lock className="w-4 h-4 shrink-0 text-[#0c1bd6]" />
                <span>
                  Default system roles cannot be renamed or deleted, but their description and permissions can be updated.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-[#334155] mb-1.5">
                  Role Name *
                </label>
                <input
                  type="text"
                  required
                  disabled={isNameLocked || isSaving || isLoadingEditRole}
                  value={roleForm.name}
                  onChange={(e) =>
                    setRoleForm({ ...roleForm, name: e.target.value })
                  }
                  placeholder="e.g. Shift Supervisor"
                  className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] disabled:opacity-60 focus:outline-none focus:border-[#0c1bd6]"
                />
              </div>

              <div>
                <label className="block font-bold text-[#334155] mb-1.5">
                  Role Description *
                </label>
                <input
                  type="text"
                  required
                  disabled={isSaving || isLoadingEditRole}
                  value={roleForm.description}
                  onChange={(e) =>
                    setRoleForm({ ...roleForm, description: e.target.value })
                  }
                  placeholder="Short summary of this role's responsibilities..."
                  className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-medium text-[#0f172a] disabled:opacity-60 focus:outline-none focus:border-[#0c1bd6]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h4 className="text-xs font-extrabold text-[#0f172a] uppercase tracking-wider">
                  Module Permission Matrix
                </h4>
                <span className="text-xs font-bold text-[#0c1bd6]">
                  {roleForm.permissions.length} / {totalPermissions} Selected
                </span>
              </div>

              {isLoadingEditRole ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs font-semibold text-[#64748b]">
                  <Loader2 className="w-4 h-4 text-[#0c1bd6] animate-spin" />
                  <span>Loading latest role permissions...</span>
                </div>
              ) : (
                renderPermissionMatrix({
                  selectedPermissions: roleForm.permissions,
                  readOnly: false,
                  lockedKeys: isEditingProtected
                    ? ESSENTIAL_ADMIN_PERMISSIONS
                    : [],
                })
              )}
            </div>
          </div>

          <div className="px-6 py-3.5 bg-[#f8fafc] border-t border-[#edf1f7] flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isSaving}
              onClick={handleCloseEditorModal}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] text-xs font-bold text-[#475569] hover:bg-white disabled:opacity-60 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isLoadingEditRole}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] disabled:opacity-60 text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {isSaving
                  ? 'Saving...'
                  : editorMode === 'edit'
                    ? 'Save Changes'
                    : 'Save Role'}
              </span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 3: Confirmation before Saving Permission Changes */}
      <Modal
        isOpen={isConfirmOpen}
        onClose={() => {
          if (!isSaving) setIsConfirmOpen(false);
        }}
        title="Confirm Permission Changes"
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-4 text-xs">
          <p className="text-[#334155] leading-relaxed">
            Are you sure you want to save the updated permissions for the{' '}
            <strong className="text-[#0f172a]">{roleForm.name}</strong> role?
          </p>

          <div className="p-3.5 rounded-xl bg-[#f4f7fb] space-y-1 text-[#334155]">
            <p>
              • Enabled Permissions:{' '}
              <strong>
                {roleForm.permissions.length} / {totalPermissions}
              </strong>
            </p>
            <p>
              • Affected Users:{' '}
              <strong>{editingRole?.userCount ?? 0} employee(s)</strong>
            </p>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => setIsConfirmOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] text-xs font-bold text-[#475569] hover:bg-[#f8fafc] disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleConfirmSaveEdit}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] disabled:opacity-60 text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer disabled:cursor-not-allowed"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>{isSaving ? 'Saving...' : 'Confirm & Save'}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Modal 4: Confirmation before Deleting Custom Role */}
      <Modal
        isOpen={Boolean(deletingRole)}
        onClose={handleCloseDeleteModal}
        title="Delete Custom Role"
        maxWidth="max-w-md"
      >
        {deletingRole && (
          <div className="p-6 space-y-4 text-xs">
            {deleteError && (
              <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold">
                {deleteError}
              </div>
            )}

            <p className="text-[#334155] leading-relaxed">
              Are you sure you want to permanently delete the custom role{' '}
              <strong className="text-[#0f172a]">{deletingRole.name}</strong>?
            </p>

            <div className="p-3.5 rounded-xl bg-[#f4f7fb] space-y-1 text-[#334155]">
              <p>
                • Assigned Users:{' '}
                <strong>{deletingRole.userCount} employee(s)</strong>
              </p>
              <p>
                • Enabled Permissions:{' '}
                <strong>
                  {deletingRole.permissions.length} / {totalPermissions}
                </strong>
              </p>
            </div>

            {deletingRole.userCount > 0 && (
              <p className="text-[#b45309] bg-[#fffbeb] border border-[#fde68a] p-3 rounded-xl font-semibold">
                Roles currently assigned to employees cannot be deleted until those users are reassigned.
              </p>
            )}

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleCloseDeleteModal}
                className="px-4 py-2 rounded-xl border border-[#d6deeb] text-xs font-bold text-[#475569] hover:bg-[#f8fafc] disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDeleteRole}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] disabled:opacity-60 text-white text-xs font-bold shadow-[0_6px_16px_rgba(220,38,38,0.22)] cursor-pointer disabled:cursor-not-allowed"
              >
                {isDeleting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>{isDeleting ? 'Deleting...' : 'Delete Role'}</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default RolesPermissions;
