import apiClient from '../../../services/api';

const buildQueryString = (params = {}) => {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      sp.set(key, String(val).trim());
    }
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : '';
};

export const extractQrApiError = (
  err,
  fallback = 'Unable to complete QR code request.'
) => {
  if (!err) return fallback;
  if (err?.statusCode === 401 || err?.status === 401) {
    return 'Session expired or unauthorized. Please sign in again.';
  }
  if (err?.statusCode === 403 || err?.status === 403) {
    return (
      err?.data?.detail ||
      'You do not have permission to perform this QR action.'
    );
  }
  if (err?.statusCode === 404 || err?.status === 404) {
    return (
      err?.data?.detail ||
      'Invalid or inactive QR code. Please scan a valid Sanko machine QR code.'
    );
  }
  const detail = err?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) return detail.trim();
  if (Array.isArray(detail) && detail.length > 0) {
    const msgs = detail
      .map((item) => (typeof item === 'string' ? item : item?.msg))
      .filter(Boolean);
    if (msgs.length > 0) return msgs.join(' • ');
  }
  if (err?.data?.message) return String(err.data.message);
  if (err?.message) return String(err.message);
  return fallback;
};

export const parseScannedQrToken = (rawText) => {
  const cleaned = String(rawText || '').trim();
  if (!cleaned) return '';
  // If QR encodes a URL with ?token=... or /scan/<token>, extract the token cleanly
  try {
    if (/^https?:\/\//i.test(cleaned)) {
      const url = new URL(cleaned);
      const tokenParam = url.searchParams.get('token');
      if (tokenParam && tokenParam.trim()) return tokenParam.trim();
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length > 0) return parts[parts.length - 1].trim();
    }
  } catch {
    // Fall back to raw text
  }
  return cleaned;
};

export const qrCodeApiService = {
  // POST /api/machine-qr/generate
  async generateMachineQr({ machine_id, sub_machine_id = null, qr_label = null }) {
    const payload = {
      machine_id: Number(machine_id),
      sub_machine_id: sub_machine_id != null && sub_machine_id !== '' ? Number(sub_machine_id) : null,
      ...(qr_label ? { qr_label: String(qr_label).trim() } : {}),
    };
    return apiClient.post('/api/machine-qr/generate', payload);
  },

  // GET /api/machine-qr/list
  async listMachineQrs(params = {}) {
    const qs = buildQueryString(params);
    return apiClient.get(`/api/machine-qr/list${qs}`);
  },

  // GET /api/machine-qr/scan/{qr_token}
  async scanMachineQr(qrToken) {
    const token = parseScannedQrToken(qrToken);
    if (!token) {
      throw new Error('QR token is empty.');
    }
    return apiClient.get(`/api/machine-qr/scan/${encodeURIComponent(token)}`);
  },
};

export default qrCodeApiService;
