import apiClient from '../../../services/api';
import {
  AUTH_TOKEN_KEY,
  getToken,
  saveToken,
  clearToken,
} from '../../../utils/storage';

// Preserved as null only so existing Navbar import compiles until Navbar is updated
export const defaultUser = null;

export { AUTH_TOKEN_KEY, getToken, saveToken, clearToken };

// POST /api/auth/login -> { success, message, token, user, role, permissions }
export const login = async (employeeCode, password, rememberMe = false) => {
  const shouldRemember = Boolean(rememberMe);

  const response = await apiClient.post('/api/auth/login', {
    employeeCode: employeeCode?.trim(),
    password,
    rememberMe: shouldRemember,
  });

  if (response?.token) {
    saveToken(response.token, shouldRemember);
  }

  return response;
};

// GET /api/auth/me -> { success, user, role, permissions }
export const getMe = async () => {
  const token = getToken();

  if (!token) {
    const error = new Error('Authentication token is missing.');
    error.statusCode = 401;
    throw error;
  }

  return apiClient.get('/api/auth/me', { token });
};

// POST /api/auth/logout -> clears token from both storages even if API request fails
export const logout = async () => {
  const token = getToken();

  try {
    if (token) {
      return await apiClient.post('/api/auth/logout', undefined, { token });
    }

    return {
      success: true,
      message: 'Logged out successfully.',
    };
  } catch {
    return {
      success: true,
      message: 'Logged out locally.',
    };
  } finally {
    clearToken();
  }
};

const getSession = () => ({
  isAuthenticated: Boolean(getToken()),
  user: null,
});

export const authService = {
  login,
  getMe,
  logout,
  getToken,
  saveToken,
  clearToken,
  getSession,
};

export default authService;
