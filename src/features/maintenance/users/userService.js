import apiClient from '../../../services/api';

export const USER_DEPARTMENTS = [
  'Administration',
  'Maintenance',
  'Production',
  'Tool Room',
  'Quality & Process',
  'Electrical & Controls',
];

// Empty fallback array preserved for import compatibility (no mock employee records)
export const initialUsers = [];

const normalizeUser = (user) => {
  if (!user || typeof user !== 'object') return null;
  const userId = user.userId ?? user.id ?? user._id ?? null;

  return {
    ...user,
    userId,
    id: userId,
    employeeCode: user.employeeCode ?? '',
    fullName: user.fullName ?? '',
    email: user.email ?? '',
    phoneNumber: user.phoneNumber ?? '',
    department: user.department ?? '',
    plant: user.plant ?? '',
    roleId: user.roleId ?? user.role?.roleId ?? user.role?.id ?? null,
    roleName: user.roleName ?? user.role?.roleName ?? user.role?.name ?? '',
    status: user.status ?? 'Active',
  };
};

const normalizeUserRole = (role) => {
  if (!role || typeof role !== 'object') return null;
  const roleId = role.roleId ?? role.id ?? role._id ?? null;
  const roleName = role.roleName ?? role.name ?? '';

  return {
    ...role,
    roleId,
    id: roleId,
    roleName,
    name: roleName,
  };
};

// GET /api/users -> fetch all employees from backend
export const getUsers = async (params = {}) => {
  const searchParams = new URLSearchParams();

  if (params.search?.trim()) {
    searchParams.set('search', params.search.trim());
  }
  if (params.role && params.role !== 'All Roles') {
    searchParams.set('role', params.role);
  }
  if (params.roleId) {
    searchParams.set('roleId', String(params.roleId));
  }
  if (params.status && params.status !== 'All Status') {
    searchParams.set('status', params.status);
  }
  if (params.page) {
    searchParams.set('page', String(params.page));
  }
  if (params.limit) {
    searchParams.set('limit', String(params.limit));
  }

  const queryString = searchParams.toString();
  const endpoint = queryString ? `/api/users?${queryString}` : '/api/users';

  const response = await apiClient.get(endpoint);
  const rawUsers = Array.isArray(response)
    ? response
    : Array.isArray(response?.users)
      ? response.users
      : Array.isArray(response?.data)
        ? response.data
        : [];

  return rawUsers.map(normalizeUser).filter(Boolean);
};

// GET /api/users/:id -> fetch single employee by userId
export const getUserById = async (id) => {
  const response = await apiClient.get(`/api/users/${encodeURIComponent(id)}`);
  const rawUser = response?.user ?? response?.data ?? response;
  return normalizeUser(rawUser);
};

// GET /api/users/roles -> fetch available roles
export const getUserRoles = async () => {
  const response = await apiClient.get('/api/users/roles');
  const rawRoles = Array.isArray(response)
    ? response
    : Array.isArray(response?.roles)
      ? response.roles
      : Array.isArray(response?.data)
        ? response.data
        : [];

  return rawRoles.map(normalizeUserRole).filter(Boolean);
};

// POST /api/users -> create a new employee
export const createUser = async (data) => {
  const response = await apiClient.post('/api/users', data);
  const rawUser = response?.user ?? response?.data ?? null;

  return {
    ...response,
    user: normalizeUser(rawUser),
  };
};

// PUT /api/users/:id -> update employee profile, role, status, and optional password
export const updateUser = async (id, data) => {
  const response = await apiClient.put(`/api/users/${encodeURIComponent(id)}`, data);
  const rawUser = response?.user ?? response?.data ?? null;

  return {
    ...response,
    user: normalizeUser(rawUser),
  };
};

// DELETE /api/users/:id -> delete an employee
export const deleteUser = async (id) => {
  return apiClient.delete(`/api/users/${encodeURIComponent(id)}`);
};

// PATCH /api/users/:id/status -> activate or deactivate employee account
export const updateUserStatus = async (id, status) => {
  const response = await apiClient.patch(
    `/api/users/${encodeURIComponent(id)}/status`,
    { status }
  );
  const rawUser = response?.user ?? response?.data ?? null;

  return {
    ...response,
    user: normalizeUser(rawUser),
  };
};

export const userService = {
  getUsers,
  getUserById,
  getUserRoles,
  createUser,
  updateUser,
  deleteUser,
  updateUserStatus,
};

export default userService;
