import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus,
  RotateCcw,
  Eye,
  EyeOff,
  Edit3,
  Power,
  Mail,
  Phone,
  Building2,
  Calendar,
  AlertCircle,
  Loader2,
  X,
} from 'lucide-react';
import {
  createUser,
  getUserById,
  getUserRoles,
  getUsers,
  updateUser,
  updateUserStatus,
} from './userService';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import SearchInput from '../../components/common/SearchInput';
import TablePagination from '../../components/common/TablePagination';
import { usePagination } from '../../hooks/usePagination';

const roleBadgeStyle = (role) => {
  switch (role) {
    case 'Admin':
      return 'bg-[#eef4ff] text-[#0b57d0]';
    case 'Engineer':
      return 'bg-[#f3eefe] text-[#7c3aed]';
    case 'Technician':
      return 'bg-[#fff4e5] text-[#c2410c]';
    case 'Production Engineer':
      return 'bg-[#e8f8ef] text-[#15803d]';
    default:
      return 'bg-[#f1f5f9] text-[#475569]';
  }
};

const formatCreatedDate = (isoValue) => {
  if (!isoValue) return '—';
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return String(isoValue);
  return parsed.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

const suggestNextEmployeeCode = (usersList) => {
  const maxSuffix = usersList.reduce((maxVal, item) => {
    const match = String(item.employeeCode || '').match(/^SG-EMP-(\d+)$/i);
    if (!match) return maxVal;
    const num = Number(match[1]);
    return Number.isFinite(num) && num > maxVal ? num : maxVal;
  }, 0);

  const nextNum = String(maxSuffix + 1).padStart(3, '0');
  return `SG-EMP-${nextNum}`;
};

const emptyFormState = {
  userId: null,
  employeeId: '',
  fullName: '',
  email: '',
  phoneNumber: '',
  plant: '',
  roleId: '',
  password: '',
  confirmPassword: '',
  status: 'Active',
};

const UserManagement = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { notify } = useNotifications();

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);

  // Loading & Error State
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [togglingUserId, setTogglingUserId] = useState(null);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('All Roles');
  const [statusFilter, setStatusFilter] = useState('All Status');

  // Modals State
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [formData, setFormData] = useState(emptyFormState);
  const [formError, setFormError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [detailsError, setDetailsError] = useState('');

  const handleUnauthorized = useCallback(
    async (error) => {
      if (error?.statusCode === 401) {
        await logout();
        navigate('/login', { replace: true });
        return true;
      }
      return false;
    },
    [logout, navigate]
  );

  const handleRetryLoad = async () => {
    setIsInitialLoading(true);
    setPageError('');

    try {
      const [fetchedUsers, fetchedRoles] = await Promise.all([
        getUsers(),
        getUserRoles(),
      ]);
      setUsers(fetchedUsers);
      setRoles(fetchedRoles);
    } catch (error) {
      const redirected = await handleUnauthorized(error);
      if (!redirected) {
        setPageError(
          error?.message || 'Failed to load employees from the server.'
        );
      }
    } finally {
      setIsInitialLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;

    const fetchInitialDirectory = async () => {
      try {
        const [fetchedUsers, fetchedRoles] = await Promise.all([
          getUsers(),
          getUserRoles(),
        ]);
        if (isMounted) {
          setUsers(fetchedUsers);
          setRoles(fetchedRoles);
        }
      } catch (error) {
        const redirected = await handleUnauthorized(error);
        if (!redirected && isMounted) {
          setPageError(
            error?.message || 'Failed to load employees from the server.'
          );
        }
      } finally {
        if (isMounted) {
          setIsInitialLoading(false);
        }
      }
    };

    fetchInitialDirectory();

    return () => {
      isMounted = false;
    };
  }, [handleUnauthorized]);

  const refreshUsersList = async (updatedSelectedUserId = null) => {
    const latestUsers = await getUsers();
    setUsers(latestUsers);

    if (updatedSelectedUserId !== null) {
      const refreshedSelection =
        latestUsers.find((u) => u.userId === updatedSelectedUserId) || null;
      setSelectedUser(refreshedSelection);
    }
  };
  // Null-safe client-side search & filter
  const filteredUsers = users.filter((emp) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      (emp.employeeCode || '').toLowerCase().includes(query) ||
      (emp.fullName || '').toLowerCase().includes(query) ||
      (emp.email || '').toLowerCase().includes(query) ||
      (emp.phoneNumber || '').toLowerCase().includes(query);
    const matchesRole =
      roleFilter === 'All Roles' || emp.roleName === roleFilter;
    const matchesStatus =
      statusFilter === 'All Status' || emp.status === statusFilter;

    return matchesSearch && matchesRole && matchesStatus;
  });

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems: paginatedUsers,
    setCurrentPage,
  } = usePagination(
    filteredUsers,
    10,
    `${searchQuery}|${roleFilter}|${statusFilter}`
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setRoleFilter('All Roles');
    setStatusFilter('All Status');
  };

  const getDefaultRoleId = () => {
    const preferred = roles.find((r) => r.roleName === 'Engineer') || roles[0];
    return preferred ? String(preferred.roleId) : '';
  };

  const handleOpenAddModal = () => {
    setIsEditMode(false);
    setFormError('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setFormData({
      ...emptyFormState,
      employeeId: suggestNextEmployeeCode(users),
      roleId: getDefaultRoleId(),
    });
    setIsFormModalOpen(true);
  };

  const handleViewUser = async (emp) => {
    setDetailsError('');
    setSelectedUser(emp);

    if (!emp?.userId) return;
    try {
      const freshUser = await getUserById(emp.userId);
      if (freshUser) {
        setSelectedUser((current) =>
          current && current.userId === emp.userId ? freshUser : current
        );
      }
    } catch (error) {
      const redirected = await handleUnauthorized(error);
      if (!redirected) {
        setDetailsError(
          error?.message || 'Unable to refresh employee details from the server.'
        );
      }
    }
  };

  const handleOpenEditModal = (emp) => {
    setIsEditMode(true);
    setFormError('');
    setShowPassword(false);
    setShowConfirmPassword(false);
    setFormData({
      userId: emp.userId,
      employeeId: emp.employeeCode || '',
      fullName: emp.fullName || '',
      email: emp.email || '',
      phoneNumber: emp.phoneNumber || '',
      department: emp.department ?? '',
      plant: emp.plant || '',
      roleId: emp.roleId ? String(emp.roleId) : getDefaultRoleId(),
      password: '',
      confirmPassword: '',
      status: emp.status || 'Active',
    });
    setIsFormModalOpen(true);
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    setFormError('');

    const trimmedCode = formData.employeeId.trim();
    const trimmedName = formData.fullName.trim();
    const parsedRoleId = Number(formData.roleId);

    if (!isEditMode && !trimmedCode) {
      setFormError('Employee ID is required.');
      return;
    }

    if (!trimmedName) {
      setFormError('Full Name is required.');
      return;
    }

    if (!Number.isInteger(parsedRoleId) || parsedRoleId <= 0) {
      setFormError('Please select a valid Assigned Role.');
      return;
    }

    if (!isEditMode) {
      if (!formData.password || formData.password.length < 8) {
        setFormError('Password must be at least 8 characters long.');
        return;
      }
      if (formData.password !== formData.confirmPassword) {
        setFormError('Password and Confirm Password do not match.');
        return;
      }
    } else if (formData.password || formData.confirmPassword) {
      if (formData.password.length < 8) {
        setFormError('New password must be at least 8 characters long.');
        return;
      }
      if (formData.password !== formData.confirmPassword) {
        setFormError('Password and Confirm Password do not match.');
        return;
      }
    }

    setIsSubmitting(true);

    try {
      if (isEditMode) {
        const updatePayload = {
          fullName: trimmedName,
          email: formData.email.trim(),
          phoneNumber: formData.phoneNumber.trim(),
          department: formData.department,
          plant: formData.plant,
          roleId: parsedRoleId,
          status: formData.status,
        };

        if (formData.password) {
          updatePayload.password = formData.password;
        }

        await updateUser(formData.userId, updatePayload);
        await refreshUsersList(
          selectedUser?.userId === formData.userId ? formData.userId : null
        );
        notify({
          type: 'success',
          title: 'User Updated',
          message: `User "${trimmedName}" updated successfully.`,
          roles: ['Admin'],
          route: '/admin/users',
        });
      } else {
        await createUser({
          employeeCode: trimmedCode,
          fullName: trimmedName,
          email: formData.email.trim(),
          phoneNumber: formData.phoneNumber.trim(),
          department: formData.department,
          plant: formData.plant,
          roleId: parsedRoleId,
          password: formData.password,
          status: formData.status,
        });
        await refreshUsersList();
        notify({
          type: 'success',
          title: 'User Created',
          message: `User "${trimmedName}" (${trimmedCode}) created successfully.`,
          roles: ['Admin'],
          route: '/admin/users',
        });
      }

      setIsFormModalOpen(false);
    } catch (error) {
      const redirected = await handleUnauthorized(error);
      if (!redirected) {
        setFormError(
          error?.message || 'Unable to save employee. Please try again.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (emp) => {
    if (!emp?.userId || togglingUserId !== null) return;

    const nextStatus = emp.status === 'Active' ? 'Inactive' : 'Active';
    setPageError('');
    setDetailsError('');
    setTogglingUserId(emp.userId);

    try {
      const response = await updateUserStatus(emp.userId, nextStatus);
      const updatedUser = response?.user;

      if (updatedUser) {
        setUsers((prev) =>
          prev.map((u) => (u.userId === updatedUser.userId ? updatedUser : u))
        );
        if (selectedUser && selectedUser.userId === updatedUser.userId) {
          setSelectedUser(updatedUser);
        }
      } else {
        await refreshUsersList(selectedUser?.userId || null);
      }
    } catch (error) {
      const redirected = await handleUnauthorized(error);
      if (!redirected) {
        const message =
          error?.message || 'Failed to update employee account status.';
        if (selectedUser && selectedUser.userId === emp.userId) {
          setDetailsError(message);
        } else {
          setPageError(message);
        }
      }
    } finally {
      setTogglingUserId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Section: Title, Subtitle & Add User Button */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] p-5 sm:p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-[#0f172a]">
            User Management
          </h2>
          <p className="text-xs font-medium text-[#64748b] mt-0.5">
            Manage employees, assign roles and control user access.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAddModal}
          disabled={isInitialLoading || roles.length === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold shadow-[0_6px_16px_rgba(11,87,208,0.22)] transition-all cursor-pointer shrink-0 self-start sm:self-auto disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <Plus className="w-4 h-4" />
          <span>Add User</span>
        </button>
      </section>

      {/* Page-Level API Error Alert */}
      {pageError && (
        <div
          role="alert"
          className="bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] rounded-2xl px-4 py-3 text-xs font-bold flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{pageError}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRetryLoad}
              className="px-2.5 py-1 rounded-lg bg-white/80 hover:bg-white text-[#b91c1c] font-bold transition-colors cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => setPageError('')}
              aria-label="Dismiss error"
              className="p-1 rounded-lg hover:bg-white/60 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Search & Filters Bar */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 flex-1">
            {/* Search by Name, ID, Email or Phone */}
            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                Search Employees
              </label>
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search by name, ID or email..."
                variant="bordered"
              />
            </div>

            {/* Filter by Role (from backend dbo.roles) */}
            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                Assigned Role
              </label>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
              >
                <option value="All Roles">All Roles</option>
                {roles.map((r) => (
                  <option key={r.roleId} value={r.roleName}>
                    {r.roleName}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter by Status */}
            <div>
              <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
                Account Status
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full h-10 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0b57d0] cursor-pointer"
              >
                {['All Status', 'Active', 'Inactive'].map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className="h-10 px-4 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0b57d0] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Filters</span>
          </button>
        </div>
      </section>

      {/* Users Table */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-extrabold text-[#0f172a]">
              Employee Directory &amp; Access Control
            </h3>
            <p className="text-xs font-medium text-[#64748b] mt-0.5">
              View employee profiles, update assigned roles, and activate or deactivate user accounts
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#eef4ff] text-[#0b57d0] text-xs font-bold self-start sm:self-auto">
            {filteredUsers.length} Users Listed
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                <th className="py-3.5 px-5">Employee ID</th>
                <th className="py-3.5 px-5">Employee Name</th>
                <th className="py-3.5 px-5">Email</th>
                <th className="py-3.5 px-5">Phone Number</th>
                <th className="py-3.5 px-5">Assigned Role</th>
                <th className="py-3.5 px-5">Status</th>
                <th className="py-3.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
              {isInitialLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-[#64748b]">
                    <div className="inline-flex items-center gap-2.5 font-semibold text-[#475569]">
                      <Loader2 className="w-4 h-4 text-[#0b57d0] animate-spin" />
                      <span>Loading employees...</span>
                    </div>
                  </td>
                </tr>
              ) : (
                <>
                  {paginatedUsers.map((emp) => {
                    const isToggling = togglingUserId === emp.userId;
                    return (
                      <tr
                        key={emp.userId}
                        className="hover:bg-[#f8fafc]/80 transition-colors"
                      >
                        <td className="py-3.5 px-5 font-bold text-[#0b57d0] whitespace-nowrap">
                          {emp.employeeCode}
                        </td>
                        <td className="py-3.5 px-5 font-semibold text-[#0f172a] whitespace-nowrap">
                          {emp.fullName}
                        </td>
                        <td className="py-3.5 px-5 text-[#475569] whitespace-nowrap">
                          {emp.email || '—'}
                        </td>
                        <td className="py-3.5 px-5 text-[#475569] font-medium whitespace-nowrap">
                          {emp.phoneNumber || '—'}
                        </td>
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold ${roleBadgeStyle(
                              emp.roleName
                            )}`}
                          >
                            {emp.roleName}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 whitespace-nowrap">
                          <StatusBadge
                            status={emp.status}
                            variant={emp.status === 'Active' ? 'green' : 'slate'}
                            showDot
                          />
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => handleViewUser(emp)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f3f6fb] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(emp)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0b57d0] text-[#0b57d0] hover:text-white text-xs font-bold transition-all cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={isToggling}
                            onClick={() => handleToggleStatus(emp)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${emp.status === 'Active'
                              ? 'bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white'
                              : 'bg-[#e8f8ef] hover:bg-[#16a34a] text-[#15803d] hover:text-white'
                              }`}
                          >
                            {isToggling ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Power className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {emp.status === 'Active' ? 'Deactivate' : 'Activate'}
                            </span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-sm text-[#64748b]">
                        {users.length === 0
                          ? 'No employees found in the database.'
                          : 'No users match your current search or filter criteria.'}
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          startItem={startItem}
          endItem={endItem}
          onPageChange={setCurrentPage}
        />
      </section>

      {/* Modal 1: Add / Edit User Form */}
      <Modal
        isOpen={isFormModalOpen}
        onClose={() => {
          if (!isSubmitting) setIsFormModalOpen(false);
        }}
        title={isEditMode ? `Edit User (${formData.employeeId})` : 'Add New User'}
        subtitle={
          isEditMode
            ? 'Update employee information, assigned role, or account status'
            : 'Create a new employee account and assign role permissions'
        }
        scrollable
      >
        <form onSubmit={handleFormSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
          {formError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Employee ID */}
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Employee ID *
              </label>
              <input
                type="text"
                required
                disabled={isEditMode || isSubmitting}
                value={formData.employeeId}
                onChange={(e) =>
                  setFormData({ ...formData, employeeId: e.target.value })
                }
                placeholder="e.g. SG-EMP-009"
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] disabled:opacity-60 focus:outline-none focus:border-[#0b57d0]"
              />
            </div>

            {/* Full Name */}
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                required
                disabled={isSubmitting}
                value={formData.fullName}
                onChange={(e) =>
                  setFormData({ ...formData, fullName: e.target.value })
                }
                placeholder="e.g. Deepak Patel"
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] disabled:opacity-60 focus:outline-none focus:border-[#0b57d0]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Email Address */}
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                disabled={isSubmitting}
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                placeholder="name@sankogosei.com"
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] disabled:opacity-60 focus:outline-none focus:border-[#0b57d0]"
              />
            </div>

            {/* Phone Number */}
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Phone Number
              </label>
              <input
                type="tel"
                disabled={isSubmitting}
                value={formData.phoneNumber}
                onChange={(e) =>
                  setFormData({ ...formData, phoneNumber: e.target.value })
                }
                placeholder="+91 98200 00000"
                className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] disabled:opacity-60 focus:outline-none focus:border-[#0b57d0]"
              />
            </div>
          </div>

          {/* Assigned Role (loaded from dbo.roles) */}
          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Assigned Role *
            </label>
            <select
              required
              disabled={isSubmitting}
              value={formData.roleId}
              onChange={(e) =>
                setFormData({ ...formData, roleId: e.target.value })
              }
              className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] disabled:opacity-60 focus:outline-none focus:border-[#0b57d0] cursor-pointer"
            >
              {roles.map((r) => (
                <option key={r.roleId} value={String(r.roleId)}>
                  {r.roleName}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Password */}
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Password {isEditMode ? '(Optional)' : '*'}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required={!isEditMode}
                  minLength={8}
                  disabled={isSubmitting}
                  value={formData.password}
                  onChange={(e) =>
                    setFormData({ ...formData, password: e.target.value })
                  }
                  placeholder={
                    isEditMode ? 'Leave blank to keep current' : 'Min. 8 characters'
                  }
                  className="w-full h-10 pl-3 pr-10 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] disabled:opacity-60 focus:outline-none focus:border-[#0b57d0]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  disabled={isSubmitting}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0f172a] transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Confirm Password */}
            <div>
              <label className="block font-bold text-[#334155] mb-1.5">
                Confirm Password {isEditMode ? '(Optional)' : '*'}
              </label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  required={!isEditMode}
                  disabled={isSubmitting}
                  value={formData.confirmPassword}
                  onChange={(e) =>
                    setFormData({ ...formData, confirmPassword: e.target.value })
                  }
                  placeholder="Re-enter password"
                  className="w-full h-10 pl-3 pr-10 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] disabled:opacity-60 focus:outline-none focus:border-[#0b57d0]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  disabled={isSubmitting}
                  aria-label={
                    showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#0f172a] transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Account Status */}
          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Account Status *
            </label>
            <select
              disabled={isSubmitting}
              value={formData.status}
              onChange={(e) =>
                setFormData({ ...formData, status: e.target.value })
              }
              className="w-full h-10 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] disabled:opacity-60 focus:outline-none focus:border-[#0b57d0] cursor-pointer"
            >
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => setIsFormModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white font-bold shadow-[0_6px_16px_rgba(11,87,208,0.22)] transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>
                {isSubmitting
                  ? isEditMode
                    ? 'Updating...'
                    : 'Saving...'
                  : isEditMode
                    ? 'Update User'
                    : 'Save User'}
              </span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal 2: User Details View */}
      <Modal
        isOpen={Boolean(selectedUser)}
        onClose={() => {
          setDetailsError('');
          setSelectedUser(null);
        }}
        headerContent={
          selectedUser && (
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0b57d0] text-xs font-extrabold">
                {selectedUser.employeeCode}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-lg text-xs font-bold ${roleBadgeStyle(
                  selectedUser.roleName
                )}`}
              >
                {selectedUser.roleName}
              </span>
              <StatusBadge
                status={selectedUser.status}
                variant={selectedUser.status === 'Active' ? 'green' : 'slate'}
                showDot
                className="px-2.5 py-0.5 text-xs"
              />
            </div>
          )
        }
      >
        {selectedUser && (
          <div className="p-6 space-y-4 text-xs">
            {detailsError && (
              <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{detailsError}</span>
              </div>
            )}

            <div>
              <p className="text-[#64748b] font-medium">Employee Full Name</p>
              <h4 className="text-base font-extrabold text-[#0f172a] mt-0.5">
                {selectedUser.fullName}
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7]">
              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[#0b57d0] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[#64748b]">Email Address</p>
                  <p className="font-bold text-[#0f172a] mt-0.5 break-all">
                    {selectedUser.email || '—'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-[#0b57d0] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[#64748b]">Phone Number</p>
                  <p className="font-bold text-[#0f172a] mt-0.5">
                    {selectedUser.phoneNumber || '—'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Building2 className="w-4 h-4 text-[#0b57d0] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[#64748b]">Department</p>
                  <p className="font-bold text-[#0f172a] mt-0.5">
                    {selectedUser.department || '—'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Calendar className="w-4 h-4 text-[#0b57d0] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[#64748b]">Account Created On</p>
                  <p className="font-bold text-[#0f172a] mt-0.5">
                    {formatCreatedDate(selectedUser.createdAt)}
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                disabled={togglingUserId === selectedUser.userId}
                onClick={() => handleToggleStatus(selectedUser)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${selectedUser.status === 'Active'
                  ? 'bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white'
                  : 'bg-[#e8f8ef] hover:bg-[#16a34a] text-[#15803d] hover:text-white'
                  }`}
              >
                {togglingUserId === selectedUser.userId ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Power className="w-3.5 h-3.5" />
                )}
                <span>
                  {selectedUser.status === 'Active'
                    ? 'Deactivate Account'
                    : 'Activate Account'}
                </span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const userToEdit = selectedUser;
                    setDetailsError('');
                    setSelectedUser(null);
                    handleOpenEditModal(userToEdit);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#eef4ff] text-[#0b57d0] font-bold hover:bg-[#0b57d0] hover:text-white transition-colors cursor-pointer"
                >
                  Edit User
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDetailsError('');
                    setSelectedUser(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default UserManagement;
