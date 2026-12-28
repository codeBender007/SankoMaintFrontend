import apiClient from '../../../services/api';

// Normalize backend role payload while providing convenient display aliases
const normalizeRole = (role) => {
  if (!role || typeof role !== 'object') return null;

  const roleId = role.roleId ?? role.id ?? role._id ?? null;
  const roleName = role.roleName ?? role.name ?? '';

  return {
    ...role,
    roleId,
    id: roleId,
    roleName,
    name: roleName,
    description: role.description ?? '',
    isDefault: Boolean(role.isDefault),
    isProtected: Boolean(role.isProtected),
    userCount: Number.isFinite(Number(role.userCount)) ? Number(role.userCount) : 0,
    permissions: Array.isArray(role.permissions) ? role.permissions : [],
  };
};

// Normalize grouped permission catalog from GET /api/roles/permissions or GET /api/permissions
const normalizePermissionModules = (modules) => {
  if (!Array.isArray(modules)) return [];

  return modules.map((mod) => ({
    id: mod.id ?? mod._id ?? mod.moduleId ?? mod.name,
    name: mod.name ?? mod.moduleName ?? '',
    permissions: Array.isArray(mod.permissions)
      ? mod.permissions.map((perm) => ({
          key: perm.key ?? perm.permissionKey ?? perm.id ?? '',
          label: perm.label ?? perm.name ?? perm.key ?? '',
          displayOrder: perm.displayOrder ?? 0,
        }))
      : [],
  }));
};

// GET /api/roles -> list all roles with permissions and assigned user counts
export const getRoles = async () => {
  const response = await apiClient.get('/api/roles');
  const rawRoles = Array.isArray(response)
    ? response
    : Array.isArray(response?.roles)
      ? response.roles
      : Array.isArray(response?.data)
        ? response.data
        : [];

  return rawRoles.map(normalizeRole).filter(Boolean);
};

// GET /api/roles/permissions (with fallback to /api/permissions) -> fetch permission catalog
export const getPermissionCatalog = async () => {
  let response;
  try {
    response = await apiClient.get('/api/roles/permissions');
  } catch (error) {
    if (error?.statusCode === 404) {
      response = await apiClient.get('/api/permissions');
    } else {
      throw error;
    }
  }

  const payload = response?.data ?? response ?? {};
  const rawModules = Array.isArray(payload)
    ? payload
    : Array.isArray(payload.modules)
      ? payload.modules
      : Array.isArray(payload.permissions)
        ? payload.permissions
        : [];

  const modules = normalizePermissionModules(rawModules);
  const totalPermissions = Number.isFinite(Number(payload.totalPermissions))
    ? Number(payload.totalPermissions)
    : modules.reduce((sum, mod) => sum + mod.permissions.length, 0);

  return {
    totalPermissions,
    modules,
  };
};

// GET /api/roles/:id -> fetch single role details with actual permissions
export const getRoleById = async (roleId) => {
  const response = await apiClient.get(`/api/roles/${encodeURIComponent(roleId)}`);
  const rawRole = response?.role ?? response?.data ?? response;
  return normalizeRole(rawRole);
};

// POST /api/roles -> create a custom role
export const createRole = async ({ roleName, description, permissions }) => {
  const response = await apiClient.post('/api/roles', {
    roleName,
    description,
    permissions,
  });
  const rawRole = response?.role ?? response?.data ?? null;

  return {
    ...response,
    role: normalizeRole(rawRole),
  };
};

// PUT /api/roles/:id -> update role description, permissions, and (for custom roles) name
export const updateRole = async (roleId, payload) => {
  const response = await apiClient.put(
    `/api/roles/${encodeURIComponent(roleId)}`,
    payload
  );
  const rawRole = response?.role ?? response?.data ?? null;

  return {
    ...response,
    role: normalizeRole(rawRole),
  };
};

// DELETE /api/roles/:id -> delete an eligible custom role
export const deleteRole = async (roleId) => {
  return apiClient.delete(`/api/roles/${encodeURIComponent(roleId)}`);
};

export const roleService = {
  getRoles,
  getPermissionCatalog,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
};

export default roleService;
