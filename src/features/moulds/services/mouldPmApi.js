import apiClient from '../../../services/api';
import { extractMouldApiError } from './mouldsApi';
import { formatMouldDisplayLabel } from './mouldBreakdownsApi';
import {
  MOULD_PM_TECHNICIANS_POOL_LABEL,
  normalizeMouldPmFrequency,
  normalizeMouldPmStatus,
} from '../maintenance/mouldPmData';

const MOULD_PM_BASE = '/api/moulds/pm';

export { extractMouldApiError };

export const normalizeMouldPmSchedule = (raw) => {
  if (!raw || typeof raw !== 'object') return null;

  const scheduleId =
    raw.schedule_id ?? raw.scheduleId ?? raw.mould_pm_id ?? raw.id;
  const mouldId = raw.mould_id ?? raw.mouldId ?? raw.mould?.mould_id ?? null;
  const partNo = raw.part_no ?? raw.partNo ?? raw.mould?.part_no ?? '';
  const mouldName =
    raw.mould_name ?? raw.mouldName ?? raw.mould?.mould_name ?? '';
  const pmCode =
    raw.pm_code ??
    raw.pmCode ??
    (scheduleId ? `MPM-${String(scheduleId).padStart(3, '0')}` : '');
  const frequency = normalizeMouldPmFrequency(raw.frequency);
  const status = normalizeMouldPmStatus(raw.status);

  return {
    id: scheduleId,
    scheduleId,
    schedule_id: scheduleId,
    mouldPmId: scheduleId,
    pmCode,
    pm_code: pmCode,
    mouldId,
    mould_id: mouldId,
    partNo,
    part_no: partNo,
    mouldName,
    mould_name: mouldName,
    mouldLabel: formatMouldDisplayLabel(partNo, mouldName, mouldId),
    frequency,
    scheduledDate: raw.scheduled_date ?? raw.scheduledDate ?? '',
    assignedTechnician: MOULD_PM_TECHNICIANS_POOL_LABEL,
    status,
    rawStatus: raw.status ?? 'OPEN',
    isActive: raw.is_active ?? raw.isActive ?? true,
    createdAt: raw.created_at ?? raw.createdAt ?? null,
    updatedAt: raw.updated_at ?? raw.updatedAt ?? null,
  };
};

export const normalizeMouldPmInspection = (raw) => {
  if (!raw || typeof raw !== 'object') return null;

  const inspectionId = raw.inspection_id ?? raw.inspectionId ?? raw.id;
  const scheduleId = raw.schedule_id ?? raw.scheduleId ?? null;
  const mouldId = raw.mould_id ?? raw.mouldId ?? null;
  const partNo = raw.part_no ?? raw.partNo ?? '';
  const mouldName = raw.mould_name ?? raw.mouldName ?? '';
  const pmCode =
    raw.pm_code ??
    raw.pmCode ??
    (scheduleId ? `MPM-${String(scheduleId).padStart(3, '0')}` : '');
  const frequency = normalizeMouldPmFrequency(raw.frequency);
  const status = normalizeMouldPmStatus(raw.status);

  const rawSpareParts = Array.isArray(raw.spare_parts)
    ? raw.spare_parts
    : Array.isArray(raw.spareParts)
      ? raw.spareParts
      : [];

  return {
    id: inspectionId,
    inspectionId,
    inspection_id: inspectionId,
    scheduleId,
    schedule_id: scheduleId,
    pmCode,
    pm_code: pmCode,
    mouldId,
    mould_id: mouldId,
    partNo,
    part_no: partNo,
    mouldName,
    mould_name: mouldName,
    mouldLabel: formatMouldDisplayLabel(partNo, mouldName, mouldId),
    frequency,
    periodKey: raw.period_key ?? raw.periodKey ?? '',
    status,
    rawStatus: raw.status ?? 'DRAFT',
    scheduledDate:
      raw.scheduled_date ?? raw.scheduledDate ?? raw.inspection_date ?? '',
    inspectionDate: raw.inspection_date ?? raw.inspectionDate ?? '',
    startTime: raw.start_time ?? raw.startTime ?? '',
    endTime: raw.end_time ?? raw.endTime ?? '',
    observations: raw.observations ?? '',
    rejectionRemarks: raw.rejection_remarks ?? raw.rejectionRemarks ?? '',
    performedBy: raw.performed_by_name ?? raw.performedByName ?? '',
    verifiedBy: raw.verified_by_name ?? raw.verifiedByName ?? '',
    approvedBy: raw.approved_by_name ?? raw.approvedByName ?? '',
    submittedAt: raw.submitted_at ?? raw.submittedAt ?? null,
    verifiedAt: raw.verified_at ?? raw.verifiedAt ?? null,
    approvedAt: raw.approved_at ?? raw.approvedAt ?? null,
    responses: Array.isArray(raw.responses) ? raw.responses : [],
    spareParts: rawSpareParts.map((sp) => ({
      pm_spare_id: sp.pm_spare_id ?? sp.pmSpareId ?? null,
      part_id: sp.part_id ?? sp.PartId ?? sp.partId ?? null,
      part_name: sp.part_name ?? sp.PartName ?? sp.partName ?? '',
      quantity_used: Number(sp.quantity_used ?? sp.quantityUsed ?? 0),
      day_number: sp.day_number ?? sp.dayNumber ?? null,
    })),
    createdAt: raw.created_at ?? raw.createdAt ?? null,
    updatedAt: raw.updated_at ?? raw.updatedAt ?? null,
  };
};

// ============================================================================
// 1. Schedules (/api/moulds/pm/schedules)
// ============================================================================

export const listMouldPmSchedules = async ({
  search = '',
  mouldId = '',
  frequency = '',
  status = '',
  month = '',
  year = '',
  page = 1,
  pageSize = 200,
  signal,
} = {}) => {
  const params = new URLSearchParams();
  if (search && search.trim()) params.set('search', search.trim());
  if (mouldId) params.set('mould_id', String(mouldId));
  if (frequency && frequency !== 'All Frequencies') {
    params.set('frequency', frequency);
  }
  if (status && status !== 'All Status') params.set('status', status);
  if (month) params.set('month', String(month));
  if (year) params.set('year', String(year));
  if (page) params.set('page', String(page));
  if (pageSize) params.set('page_size', String(pageSize));

  const qs = params.toString();
  const response = await apiClient.get(
    qs ? `${MOULD_PM_BASE}/schedules?${qs}` : `${MOULD_PM_BASE}/schedules`,
    { signal }
  );

  const rawItems = Array.isArray(response?.items)
    ? response.items
    : Array.isArray(response?.data)
      ? response.data
      : Array.isArray(response)
        ? response
        : [];
  const items = rawItems.map(normalizeMouldPmSchedule).filter(Boolean);
  return {
    items,
    total: typeof response?.total === 'number' ? response.total : items.length,
    page: response?.page ?? page,
    pageSize: response?.page_size ?? pageSize,
  };
};

export const getMouldPmScheduleById = async (identifier, { signal } = {}) => {
  const response = await apiClient.get(
    `${MOULD_PM_BASE}/schedules/${encodeURIComponent(identifier)}`,
    { signal }
  );
  return normalizeMouldPmSchedule(response?.data ?? response);
};

export const createMouldPmSchedule = async ({
  mould_id,
  frequency,
  scheduled_date,
}) => {
  const response = await apiClient.post(`${MOULD_PM_BASE}/schedules`, {
    mould_id,
    frequency,
    scheduled_date,
  });
  return {
    schedule: normalizeMouldPmSchedule(response?.data ?? response),
    message: response?.message || 'Mould PM schedule created successfully.',
  };
};

export const updateMouldPmSchedule = async (
  identifier,
  { mould_id, frequency, scheduled_date }
) => {
  const response = await apiClient.put(
    `${MOULD_PM_BASE}/schedules/${encodeURIComponent(identifier)}`,
    { mould_id, frequency, scheduled_date }
  );
  return {
    schedule: normalizeMouldPmSchedule(response?.data ?? response),
    message: response?.message || 'Mould PM schedule updated successfully.',
  };
};

export const patchMouldPmSchedule = async (identifier, payload) => {
  const response = await apiClient.patch(
    `${MOULD_PM_BASE}/schedules/${encodeURIComponent(identifier)}`,
    payload
  );
  return {
    schedule: normalizeMouldPmSchedule(response?.data ?? response),
    message: response?.message || 'Mould PM schedule updated successfully.',
  };
};

export const deleteMouldPmSchedule = async (identifier) => {
  const response = await apiClient.delete(
    `${MOULD_PM_BASE}/schedules/${encodeURIComponent(identifier)}`
  );
  return {
    success: Boolean(response?.success ?? true),
    message: response?.message || 'Mould PM schedule deleted successfully.',
  };
};

// ============================================================================
// 2. Templates (/api/moulds/pm/templates)
// ============================================================================

export const listMouldPmTemplates = async (frequency = '', { signal } = {}) => {
  const params = new URLSearchParams();
  if (frequency && frequency !== 'All Frequencies') {
    params.set('frequency', frequency);
  }
  const qs = params.toString();
  const response = await apiClient.get(
    qs ? `${MOULD_PM_BASE}/templates?${qs}` : `${MOULD_PM_BASE}/templates`,
    { signal }
  );
  return Array.isArray(response?.items)
    ? response.items
    : Array.isArray(response)
      ? response
      : [];
};

// ============================================================================
// 3. History & Inspections (/api/moulds/pm/history & /inspections/*)
// ============================================================================

export const listMouldPmHistory = async ({
  search = '',
  mouldId = '',
  frequency = '',
  status = '',
  page = 1,
  pageSize = 200,
  signal,
} = {}) => {
  const params = new URLSearchParams();
  if (search && search.trim()) params.set('search', search.trim());
  if (mouldId) params.set('mould_id', String(mouldId));
  if (frequency && frequency !== 'All Frequencies') {
    params.set('frequency', frequency);
  }
  if (status && status !== 'All Status') params.set('status', status);
  if (page) params.set('page', String(page));
  if (pageSize) params.set('page_size', String(pageSize));

  const qs = params.toString();
  const response = await apiClient.get(
    qs ? `${MOULD_PM_BASE}/history?${qs}` : `${MOULD_PM_BASE}/history`,
    { signal }
  );
  const rawItems = Array.isArray(response?.items)
    ? response.items
    : Array.isArray(response?.data)
      ? response.data
      : Array.isArray(response)
        ? response
        : [];
  const items = rawItems.map(normalizeMouldPmInspection).filter(Boolean);
  return {
    items,
    total: typeof response?.total === 'number' ? response.total : items.length,
    page: response?.page ?? page,
    pageSize: response?.page_size ?? pageSize,
  };
};

export const getMouldPmInspectionsBySchedule = async (
  scheduleIdentifier,
  { periodKey = '', signal } = {}
) => {
  const params = new URLSearchParams();
  if (periodKey) params.set('period_key', periodKey);
  const qs = params.toString();
  const url = `${MOULD_PM_BASE}/inspections/by-schedule/${encodeURIComponent(scheduleIdentifier)}${qs ? `?${qs}` : ''}`;
  const response = await apiClient.get(url, { signal });
  const rawItems = Array.isArray(response?.items)
    ? response.items
    : Array.isArray(response)
      ? response
      : [];
  return rawItems.map(normalizeMouldPmInspection).filter(Boolean);
};

export const getMouldPmInspectionById = async (
  inspectionId,
  { signal } = {}
) => {
  const response = await apiClient.get(
    `${MOULD_PM_BASE}/inspections/${encodeURIComponent(inspectionId)}`,
    { signal }
  );
  return normalizeMouldPmInspection(response?.data ?? response);
};

// ============================================================================
// 4. Workflow Transitions (Draft -> Submit -> Verify -> Approve / Reject)
// ============================================================================

export const saveMouldPmDraft = async (payload) => {
  const response = await apiClient.post(
    `${MOULD_PM_BASE}/inspections/draft`,
    payload
  );
  return {
    inspection: normalizeMouldPmInspection(response?.data ?? response),
    message: response?.message || 'Mould PM checksheet draft saved.',
  };
};

export const submitMouldPmInspection = async (inspectionId) => {
  const response = await apiClient.post(
    `${MOULD_PM_BASE}/inspections/${encodeURIComponent(inspectionId)}/submit`,
    {}
  );
  return {
    inspection: normalizeMouldPmInspection(response?.data ?? response),
    message:
      response?.message || 'Mould PM checksheet submitted for Engineer review.',
  };
};

export const verifyMouldPmInspection = async (inspectionId) => {
  const response = await apiClient.post(
    `${MOULD_PM_BASE}/inspections/${encodeURIComponent(inspectionId)}/verify`,
    {}
  );
  return {
    inspection: normalizeMouldPmInspection(response?.data ?? response),
    message:
      response?.message ||
      'Mould PM checksheet verified and sent for Admin approval.',
  };
};

export const approveMouldPmInspection = async (inspectionId) => {
  const response = await apiClient.post(
    `${MOULD_PM_BASE}/inspections/${encodeURIComponent(inspectionId)}/approve`,
    {}
  );
  return {
    inspection: normalizeMouldPmInspection(response?.data ?? response),
    nextSchedule: response?.next_schedule
      ? normalizeMouldPmSchedule(response.next_schedule)
      : null,
    message: response?.message || 'Mould PM checksheet approved and closed.',
  };
};

export const rejectMouldPmInspection = async (
  inspectionId,
  rejectionRemarks
) => {
  const response = await apiClient.post(
    `${MOULD_PM_BASE}/inspections/${encodeURIComponent(inspectionId)}/reject`,
    { rejection_remarks: rejectionRemarks }
  );
  return {
    inspection: normalizeMouldPmInspection(response?.data ?? response),
    message:
      response?.message ||
      'Mould PM checksheet rejected and returned to Technician.',
  };
};
