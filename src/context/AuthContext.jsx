import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  authService,
  clearToken,
  getMe,
  getToken,
} from '../features/maintenance/auth/authService';

const AuthContext = createContext(null);

// Build 1-2 character avatar initials from the employee's full name or code
const getInitials = (fullName, employeeCode) => {
  const cleanName = fullName?.trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return cleanName.slice(0, 2).toUpperCase();
  }

  const cleanCode = employeeCode?.trim();
  if (cleanCode) {
    return cleanCode.slice(0, 2).toUpperCase();
  }

  return 'U';
};

// Keep all backend user fields intact while adding UI display aliases used across pages
const normalizeUser = (backendUser, backendRole) => {
  if (!backendUser) return null;

  const roleName = backendRole?.roleName || backendUser.roleName || '';
  const fullName = backendUser.fullName || '';

  return {
    ...backendUser,
    name: fullName || backendUser.employeeCode || '',
    initials: getInitials(fullName, backendUser.employeeCode),
    role: roleName,
    plant: backendUser.plant || backendUser.department || '',
  };
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(() => Boolean(getToken()));

  const resetAuthState = useCallback(() => {
    setUser(null);
    setRole(null);
    setPermissions([]);
    setIsAuthenticated(false);
  }, []);

  const applyAuthPayload = useCallback((payload) => {
    const resolved = payload?.data ?? payload;
    const nextRole = resolved?.role || null;
    const nextUser = normalizeUser(resolved?.user, nextRole);
    const nextPermissions = Array.isArray(resolved?.permissions)
      ? resolved.permissions
      : Array.isArray(nextRole?.permissions)
        ? nextRole.permissions
        : [];

    setUser(nextUser);
    setRole(nextRole);
    setPermissions(nextPermissions);
    setIsAuthenticated(Boolean(nextUser));
  }, []);

  // Restore session from saved JWT on initial application load
  useEffect(() => {
    const token = getToken();

    if (!token) {
      return undefined;
    }

    let isMounted = true;

    const restoreSession = async () => {
      try {
        const response = await getMe();
        if (isMounted) {
          applyAuthPayload(response);
        }
      } catch {
        clearToken();
        if (isMounted) {
          resetAuthState();
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    restoreSession();

    return () => {
      isMounted = false;
    };
  }, [applyAuthPayload, resetAuthState]);

  // Authenticate employee via backend and update context only on success
  const login = async (employeeCodeOrCredentials, passwordArg, rememberMeArg = false) => {
    const isObjectArg =
      employeeCodeOrCredentials !== null &&
      typeof employeeCodeOrCredentials === 'object';

    const employeeCode = isObjectArg
      ? employeeCodeOrCredentials.employeeCode ?? employeeCodeOrCredentials.userId
      : employeeCodeOrCredentials;
    const password = isObjectArg
      ? employeeCodeOrCredentials.password
      : passwordArg;
    const rememberMe = isObjectArg
      ? Boolean(employeeCodeOrCredentials.rememberMe)
      : Boolean(rememberMeArg);

    const response = await authService.login(employeeCode, password, rememberMe);
    const resolved = response?.data ?? response;

    if (
      resolved?.token &&
      (!resolved?.user || !Array.isArray(resolved?.permissions))
    ) {
      const mePayload = await getMe();
      applyAuthPayload(mePayload);
      return mePayload;
    }

    applyAuthPayload(resolved);
    return response;
  };

  // Invalidate token on backend and always reset local auth state
  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      resetAuthState();
    }
  };

  const activeRole = role?.roleName || user?.roleName || null;
  const isTechnicianRole =
    String(activeRole || '').trim().toLowerCase() === 'technician';

  // Check permissions strictly against the backend permissions array
  // Technicians no longer have access to Breakdown Management or RCA Management
  const hasPermission = useCallback(
    (permissionKey) => {
      if (!permissionKey) return true;
      if (isTechnicianRole && String(permissionKey).startsWith('breakdowns.')) {
        return false;
      }
      return permissions.includes(permissionKey);
    },
    [permissions, isTechnicianRole]
  );

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        isLoading,
        user,
        role,
        activeRole,
        permissions,
        hasPermission,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
