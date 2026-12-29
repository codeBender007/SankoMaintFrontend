import apiClient from '../../../services/api';

const MOULDS_BASE_PATH = '/api/moulds';

/**
 * Extracts a clean, user-readable error message from a backend API error.
 */
export const extractMouldApiError = (
  err,
  fallbackMessage = 'An unexpected error occurred while communicating with the server.'
) => {
  if (!err) return fallbackMessage;

  const detail = err?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail.trim();
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0];
    if (typeof first === 'string' && first.trim()) return first.trim();
    if (first?.msg) return String(first.msg);
  }

  if (typeof err?.data?.message === 'string' && err.data.message.trim()) {
    return err.data.message.trim();
  }

  if (err?.statusCode === 401) {
    return 'Your session has expired. Please log in again.';
  }
  if (err?.statusCode === 403) {
    return 'You do not have permission to perform this action.';
  }
  if (err?.statusCode === 404) {
    return 'The requested mould record was not found.';
  }
  if (err?.statusCode === 409) {
    return 'A mould with this Part No already exists.';
  }

  if (typeof err?.message === 'string' && err.message.trim()) {
    return err.message.trim();
  }

  return fallbackMessage;
};

/**
 * Normalizes a backend Mould record (snake_case) to the frontend shape (camelCase).
 */
export const normalizeMould = (raw, index = 0) => {
  if (!raw || typeof raw !== 'object') return null;

  const id = raw.mould_id ?? raw.mouldId ?? raw.id;
  return {
    id,
    mouldId: id,
    slNo: index + 1,
    partNo: raw.part_no ?? raw.partNo ?? '',
    mouldName: raw.mould_name ?? raw.mouldName ?? '',
    pmCycleTarget: raw.pm_cycle_target ?? raw.pmCycleTarget ?? '',
    plasticRawMaterial:
      raw.plastic_raw_material ?? raw.plasticRawMaterial ?? '',
    isActive: raw.is_active ?? raw.isActive ?? true,
    createdBy: raw.created_by ?? raw.createdBy ?? null,
    updatedBy: raw.updated_by ?? raw.updatedBy ?? null,
    createdAt: raw.created_at ?? raw.createdAt ?? null,
    updatedAt: raw.updated_at ?? raw.updatedAt ?? null,
  };
};

/**
 * Converts frontend form/update fields into backend snake_case payload.
 */
const buildMouldPayload = (data = {}, { partial = false } = {}) => {
  const payload = {};

  const has = (camel, snake) =>
    Object.prototype.hasOwnProperty.call(data, camel) ||
    Object.prototype.hasOwnProperty.call(data, snake);

  const pick = (camel, snake) =>
    Object.prototype.hasOwnProperty.call(data, camel)
      ? data[camel]
      : data[snake];

  const cleanText = (val) => {
    if (val === undefined || val === null) return null;
    const trimmed = String(val).trim();
    return trimmed ? trimmed : null;
  };

  if (!partial || has('partNo', 'part_no')) {
    payload.part_no = String(pick('partNo', 'part_no') ?? '').trim();
  }
  if (!partial || has('mouldName', 'mould_name')) {
    payload.mould_name = String(pick('mouldName', 'mould_name') ?? '').trim();
  }
  if (!partial || has('pmCycleTarget', 'pm_cycle_target')) {
    payload.pm_cycle_target = cleanText(
      pick('pmCycleTarget', 'pm_cycle_target')
    );
  }
  if (!partial || has('plasticRawMaterial', 'plastic_raw_material')) {
    payload.plastic_raw_material = cleanText(
      pick('plasticRawMaterial', 'plastic_raw_material')
    );
  }
  if (has('isActive', 'is_active')) {
    payload.is_active = Boolean(pick('isActive', 'is_active'));
  }

  return payload;
};

/**
 * GET /api/moulds
 */
export const listMoulds = async ({
  search = '',
  includeInactive = false,
  page = 1,
  pageSize = 500,
  signal,
} = {}) => {
  const params = new URLSearchParams();
  if (search && search.trim()) {
    params.set('search', search.trim());
  }
  if (includeInactive) {
    params.set('include_inactive', 'true');
  }
  if (page) {
    params.set('page', String(page));
  }
  if (pageSize) {
    params.set('page_size', String(pageSize));
  }

  const queryString = params.toString();
  const endpoint = queryString
    ? `${MOULDS_BASE_PATH}?${queryString}`
    : MOULDS_BASE_PATH;

  const response = await apiClient.get(endpoint, { signal });
  const rawItems = Array.isArray(response?.items)
    ? response.items
    : Array.isArray(response?.data)
      ? response.data
      : Array.isArray(response)
        ? response
        : [];

  const items = rawItems
    .map((item, idx) => normalizeMould(item, idx))
    .filter(Boolean);

  return {
    items,
    total: typeof response?.total === 'number' ? response.total : items.length,
    page: response?.page ?? page,
    pageSize: response?.page_size ?? pageSize,
  };
};

/**
 * GET /api/moulds/{mould_id}
 */
export const getMouldById = async (
  mouldId,
  { includeInactive = false, signal } = {}
) => {
  const params = new URLSearchParams();
  if (includeInactive) {
    params.set('include_inactive', 'true');
  }
  const queryString = params.toString();
  const endpoint = queryString
    ? `${MOULDS_BASE_PATH}/${encodeURIComponent(mouldId)}?${queryString}`
    : `${MOULDS_BASE_PATH}/${encodeURIComponent(mouldId)}`;

  const response = await apiClient.get(endpoint, { signal });
  const raw = response?.data ?? response;
  return normalizeMould(raw, 0);
};

/**
 * POST /api/moulds
 */
export const createMould = async (formData) => {
  const payload = buildMouldPayload(formData, { partial: false });
  const response = await apiClient.post(MOULDS_BASE_PATH, payload);
  const raw = response?.data ?? response;
  return {
    mould: normalizeMould(raw, 0),
    message: response?.message || 'Mould created successfully.',
  };
};

/**
 * PUT /api/moulds/{mould_id}
 */
export const updateMouldPut = async (mouldId, formData) => {
  const payload = buildMouldPayload(formData, { partial: false });
  const response = await apiClient.put(
    `${MOULDS_BASE_PATH}/${encodeURIComponent(mouldId)}`,
    payload
  );
  const raw = response?.data ?? response;
  return {
    mould: normalizeMould(raw, 0),
    message: response?.message || 'Mould updated successfully.',
  };
};

/**
 * PATCH /api/moulds/{mould_id}
 */
export const updateMouldPatch = async (mouldId, partialData) => {
  const payload = buildMouldPayload(partialData, { partial: true });
  const response = await apiClient.patch(
    `${MOULDS_BASE_PATH}/${encodeURIComponent(mouldId)}`,
    payload
  );
  const raw = response?.data ?? response;
  return {
    mould: normalizeMould(raw, 0),
    message: response?.message || 'Mould updated successfully.',
  };
};

/**
 * DELETE /api/moulds/{mould_id}
 */
export const deleteMould = async (mouldId) => {
  const response = await apiClient.delete(
    `${MOULDS_BASE_PATH}/${encodeURIComponent(mouldId)}`
  );
  return {
    mouldId: response?.mould_id ?? mouldId,
    message: response?.message || 'Mould deleted successfully.',
  };
};

/**
 * DELETE /api/moulds/all
 */
export const deleteAllMoulds = async () => {
  const response = await apiClient.delete(`${MOULDS_BASE_PATH}/all`);
  return {
    success: Boolean(response?.success ?? true),
    deletedCount: response?.deleted_count ?? 0,
    message: response?.message || 'All moulds deleted successfully.',
  };
};

/**
 * POST /api/moulds/upload-excel
 */
export const uploadMouldsExcel = async (
  file,
  { mode = 'upsert', signal } = {}
) => {
  const formData = new FormData();
  formData.append('file', file);

  const params = new URLSearchParams();
  if (mode) {
    params.set('mode', mode);
  }
  const queryString = params.toString();
  const endpoint = queryString
    ? `${MOULDS_BASE_PATH}/upload-excel?${queryString}`
    : `${MOULDS_BASE_PATH}/upload-excel`;

  const response = await apiClient.post(endpoint, formData, { signal });
  const rawItems = Array.isArray(response?.items) ? response.items : [];

  return {
    success: Boolean(response?.success ?? true),
    message: response?.message || 'Excel upload completed.',
    mode: response?.mode || mode,
    totalRows: response?.total_rows ?? 0,
    createdCount: response?.created_count ?? 0,
    updatedCount: response?.updated_count ?? 0,
    skippedCount: response?.skipped_count ?? 0,
    errors: Array.isArray(response?.errors) ? response.errors : [],
    items: rawItems
      .map((item, idx) => normalizeMould(item, idx))
      .filter(Boolean),
  };
};

export default {
  listMoulds,
  getMouldById,
  createMould,
  updateMouldPut,
  updateMouldPatch,
  deleteMould,
  deleteAllMoulds,
  uploadMouldsExcel,
  normalizeMould,
  extractMouldApiError,
};
