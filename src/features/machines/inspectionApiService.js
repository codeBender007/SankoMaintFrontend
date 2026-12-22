import apiClient from '../../services/api';
import { createInitialRevisions } from './checksheetService';

const INSPECTION_STATUS_TO_UI = {
  OPEN: 'Draft',
  DRAFT: 'Draft',
  IN_PROGRESS: 'Draft',
  PENDING_ENGINEER_REVIEW: 'Submitted',
  PENDING_ADMIN_APPROVAL: 'Engineer Approved',
  REJECTED_BY_ENGINEER: 'Rejected by Engineer',
  REJECTED_BY_ADMIN: 'Rejected by Admin',
  REJECTED: 'Rejected',
  CLOSED: 'Closed',
};

const ENTRY_STATUS_TO_MARK = {
  OK: 'OK',
  NOT_OK: 'NG',
  NOT_CHECKED: '',
};

const MARK_TO_ENTRY_STATUS = {
  OK: 'OK',
  NG: 'NOT_OK',
  NA: 'NOT_CHECKED',
  '': 'NOT_CHECKED',
};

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

export const extractInspectionApiError = (
  err,
  fallback = 'Unable to complete inspection request.'
) => {
  if (!err) return fallback;
  if (err?.statusCode === 401 || err?.status === 401) {
    return 'Session expired or unauthorized. Please sign in again.';
  }
  if (err?.statusCode === 403 || err?.status === 403) {
    return (
      err?.data?.detail ||
      'You do not have permission to perform this inspection action.'
    );
  }
  const detail = err?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) return detail.trim();
  if (Array.isArray(detail) && detail.length > 0) {
    const msgs = detail
      .map((item) => {
        if (typeof item === 'string') return item;
        const field = Array.isArray(item?.loc)
          ? item.loc[item.loc.length - 1]
          : '';
        return field ? `${field}: ${item?.msg || 'Invalid value'}` : item?.msg;
      })
      .filter(Boolean);
    if (msgs.length > 0) return msgs.join(' • ');
  }
  if (err?.data?.message) return String(err.data.message);
  if (err?.message) return String(err.message);
  return fallback;
};

const formatDateTimeShort = (val) => {
  if (!val) return '';
  const text = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text)) {
    return text.replace('T', ' ').slice(0, 16);
  }
  return text;
};

const callWithMethodFallback = async (
  endpoint,
  payload,
  methods = ['patch', 'put', 'post']
) => {
  let lastErr = null;
  for (let i = 0; i < methods.length; i += 1) {
    const method = methods[i];
    try {
      return await apiClient[method](endpoint, payload);
    } catch (err) {
      lastErr = err;
      const code = err?.statusCode ?? err?.status;
      if (code === 405 && i < methods.length - 1) {
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
};

export const normalizeInspectionCheckpoint = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  return {
    checkpointId: raw.checkpoint_id ?? raw.checkpointId ?? null,
    sNo: raw.s_no ?? raw.sNo ?? 0,
    checkPoint: raw.check_point ?? raw.checkPoint ?? '',
    whereToCheckSpec: raw.where_to_check_spec ?? raw.whereToCheckSpec ?? '',
    howToCheck: raw.how_to_check ?? raw.howToCheck ?? '',
    reactionPlan: raw.reaction_plan ?? raw.reactionPlan ?? '',
    frequency: raw.frequency || 'Daily',
    isActive: raw.is_active !== false,
  };
};

// Normalize InspectionOut into both Schedule row & Checksheet record shapes
export const normalizeInspectionRecord = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  const code =
    raw.inspection_code ||
    (raw.inspection_id != null ? String(raw.inspection_id) : '');
  const rawStatus = String(raw.status || 'OPEN').toUpperCase();
  const uiStatus = INSPECTION_STATUS_TO_UI[rawStatus] || 'Draft';

  const marks = {};
  const performedBy = {};
  const verifiedBy = {};

  const entries = Array.isArray(raw.daily_entries) ? raw.daily_entries : [];
  entries.forEach((entry) => {
    const sNo = entry.s_no ?? entry.checkpoint_id;
    const day = entry.day_of_month;
    if (sNo != null && day != null) {
      const mark = ENTRY_STATUS_TO_MARK[String(entry.status || '').toUpperCase()] ?? '';
      if (mark) {
        marks[`${sNo}-${day}`] = mark;
      }
      if (entry.performed_by_initial) {
        performedBy[day] = entry.performed_by_initial;
      }
      if (entry.verified_by_initial) {
        verifiedBy[day] = entry.verified_by_initial;
      }
    }
  });

  const observations = {};
  const rawObs = Array.isArray(raw.observations) ? raw.observations : [];
  rawObs.forEach((obs, idx) => {
    observations[idx + 1] = {
      date: obs.obs_date || '',
      cpNo: obs.cp_no || '',
      observation: obs.observation_and_action || '',
    };
  });

  const techName =
    raw.assigned_technician_user?.full_name ||
    raw.prepared_by ||
    'All Technicians';
  const techCode = raw.assigned_technician_user?.employee_code || '';
  const engName =
    raw.assigned_engineer_user?.full_name ||
    raw.created_by_user?.full_name ||
    '';
  const monthYear = raw.month_year || '';
  const startDate = monthYear ? `${monthYear}-01` : '';

  return {
    ...raw,
    inspection_id: raw.inspection_id ?? null,
    inspection_code: code,
    // Schedule shape fields
    scheduleId: code,
    // Checksheet record shape fields
    recordId: code,
    taskId: code,
    machineId: raw.machine_id != null ? String(raw.machine_id) : '',
    machineName: raw.machine_name || '',
    equipmentType: raw.main_machine || 'Injection Moulding Machine',
    line: raw.main_machine || '',
    monthYear,
    inspectionDate: startDate,
    scheduledDueDate: startDate,
    startDate,
    endDate: '',
    frequency: raw.frequency || 'Daily',
    isActive: rawStatus !== 'CLOSED',
    // Assignment fields
    technicianId: raw.assigned_technician_id ?? null,
    technicianCode: techCode,
    technicianName: techName,
    assignedTechnician: techName,
    assignedTechnicianCode: techCode,
    assignedTechnicianId: raw.assigned_technician_id ?? null,
    engineerId: raw.assigned_engineer_id ?? null,
    engineerName: engName,
    // Workflow status & metadata
    rawStatus,
    status: uiStatus,
    rejectedByRole:
      raw.rejected_by_role ||
      raw.rejectedByRole ||
      (rawStatus === 'REJECTED_BY_ADMIN'
        ? 'Admin'
        : rawStatus === 'REJECTED_BY_ENGINEER'
          ? 'Engineer'
          : ''),
    statusDisplay: raw.status_display || uiStatus,
    marks,
    performedBy,
    verifiedBy,
    observations,
    revisions: createInitialRevisions(),
    preparedBy: raw.prepared_by || '',
    approvedBy: raw.approved_by || raw.approved_by_user?.full_name || '',
    submittedBy:
      raw.submitted_by_user?.full_name || raw.prepared_by || techName,
    submittedByCode: raw.submitted_by_user?.employee_code || techCode,
    submittedAt: formatDateTimeShort(raw.submitted_at),
    technicianRemarks: raw.technician_remarks || '',
    reviewedBy: raw.reviewed_by_user?.full_name || '',
    reviewedAt: formatDateTimeShort(raw.reviewed_at),
    engineerRemarks: raw.engineer_remarks || '',
    adminRemarks: raw.admin_remarks || '',
    rejectionReason: raw.rejection_reason || '',
    closedBy:
      raw.closed_by_user?.full_name || raw.approved_by_user?.full_name || '',
    closedAt: formatDateTimeShort(raw.closed_at || raw.approved_at),
  };
};

// Convert DailyChecksheet working sheet into InspectionFillSubmitRequest payload
export const buildInspectionFillPayload = (sheet = {}, actorName = '') => {
  const daily_entries = [];
  const marks = sheet?.marks || {};
  const performedBy = sheet?.performedBy || {};
  const verifiedBy = sheet?.verifiedBy || {};

  Object.entries(marks).forEach(([key, markVal]) => {
    const [sNoStr, dayStr] = key.split('-');
    const sNo = Number(sNoStr);
    const day = Number(dayStr);
    if (!Number.isFinite(sNo) || !Number.isFinite(day) || day < 1 || day > 31) {
      return;
    }
    const status = MARK_TO_ENTRY_STATUS[String(markVal || '').toUpperCase()] || 'NOT_CHECKED';
    if (status === 'NOT_CHECKED' && !performedBy[day] && !verifiedBy[day]) {
      return;
    }
    daily_entries.push({
      s_no: sNo,
      day_of_month: day,
      status,
      performed_by_initial: performedBy[day] || null,
      verified_by_initial: verifiedBy[day] || null,
    });
  });

  const observations = [];
  const obsMap = sheet?.observations || {};
  Object.values(obsMap).forEach((row) => {
    const text = String(row?.observation || '').trim();
    if (!text) return;
    observations.push({
      obs_date: row?.date || null,
      cp_no: row?.cpNo || null,
      observation_and_action: text,
    });
  });

  return {
    prepared_by: sheet?.preparedBy || actorName || null,
    technician_remarks: sheet?.technicianRemarks || null,
    daily_entries,
    observations,
  };
};

export const inspectionApiService = {
  // GET /api/inspections/checkpoints
  async fetchCheckpoints(params = {}) {
    const qs = buildQueryString(params);
    const data = await apiClient.get(`/api/inspections/checkpoints${qs}`);
    const rawList = Array.isArray(data?.checkpoints)
      ? data.checkpoints
      : Array.isArray(data)
        ? data
        : [];
    return rawList.map(normalizeInspectionCheckpoint).filter(Boolean);
  },

  // GET /api/inspections (backend caps page_size at le=200; auto-paginate when total_pages > 1)
  async fetchInspections(params = {}) {
    const requestedPageSize = Math.min(
      Math.max(Number(params?.page_size ?? 200) || 200, 1),
      200
    );
    const requestedPage = params?.page ?? 1;
    const queryBase = {
      ...params,
      page: requestedPage,
      page_size: requestedPageSize,
    };

    const unwrapItems = (res) => {
      if (Array.isArray(res?.items)) return res.items;
      if (Array.isArray(res?.data?.items)) return res.data.items;
      if (Array.isArray(res?.results)) return res.results;
      if (Array.isArray(res?.data)) return res.data;
      if (Array.isArray(res)) return res;
      return [];
    };

    const qs = buildQueryString(queryBase);
    const firstData = await apiClient.get(`/api/inspections${qs}`);
    const collected = [...unwrapItems(firstData)];
    const totalPages = Math.min(Number(firstData?.total_pages ?? 1) || 1, 20);

    if (!params?.page && totalPages > 1) {
      for (let nextPage = 2; nextPage <= totalPages; nextPage += 1) {
        const nextQs = buildQueryString({ ...queryBase, page: nextPage });
        const nextData = await apiClient.get(`/api/inspections${nextQs}`);
        const nextItems = unwrapItems(nextData);
        if (nextItems.length > 0) {
          collected.push(...nextItems);
        }
      }
    }

    const items = collected.map(normalizeInspectionRecord).filter(Boolean);
    return {
      items,
      total: firstData?.total ?? items.length,
      page: firstData?.page ?? requestedPage,
      page_size: firstData?.page_size ?? requestedPageSize,
      total_pages: totalPages,
    };
  },

  // GET /api/inspections/{inspection_identifier}
  async fetchInspectionById(inspectionIdentifier) {
    const data = await apiClient.get(
      `/api/inspections/${encodeURIComponent(String(inspectionIdentifier))}`
    );
    return normalizeInspectionRecord(data?.inspection ?? data);
  },

  // POST /api/inspections
  async createInspection(payload) {
    const data = await apiClient.post('/api/inspections', payload);
    return {
      message: data?.message || 'Inspection schedule created successfully.',
      inspection: normalizeInspectionRecord(data?.inspection ?? data),
    };
  },

  // PUT /api/inspections/{inspection_identifier}
  async updateInspectionSchedule(inspectionIdentifier, payload) {
    const data = await apiClient.put(
      `/api/inspections/${encodeURIComponent(String(inspectionIdentifier))}`,
      payload
    );
    return {
      message: data?.message || 'Inspection schedule updated successfully.',
      inspection: normalizeInspectionRecord(data?.inspection ?? data),
    };
  },

  // DELETE /api/inspections/{inspection_identifier}
  async deleteInspectionSchedule(inspectionIdentifier) {
    const data = await apiClient.delete(
      `/api/inspections/${encodeURIComponent(String(inspectionIdentifier))}`
    );
    return {
      message: data?.message || 'Inspection schedule deleted successfully.',
      deletedInspectionId: data?.deleted_inspection_id ?? null,
      deletedInspectionCode:
        data?.deleted_inspection_code ?? String(inspectionIdentifier),
    };
  },

  // PATCH /api/inspections/{inspection_identifier}/fill (PUT fallback)
  async fillInspectionChecksheet(inspectionIdentifier, payload) {
    const endpoint = `/api/inspections/${encodeURIComponent(String(inspectionIdentifier))}/fill`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put']);
    return {
      message: data?.message || 'Inspection checksheet draft saved.',
      inspection: normalizeInspectionRecord(data?.inspection ?? data),
    };
  },

  // PATCH /api/inspections/{inspection_identifier}/submit (PUT / POST fallback)
  async submitInspectionChecksheet(inspectionIdentifier, payload) {
    const endpoint = `/api/inspections/${encodeURIComponent(String(inspectionIdentifier))}/submit`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message:
        data?.message || 'Inspection checksheet submitted for Engineer review.',
      inspection: normalizeInspectionRecord(data?.inspection ?? data),
    };
  },

  // PATCH /api/inspections/{inspection_identifier}/review (PUT / POST fallback)
  async reviewInspectionChecksheet(inspectionIdentifier, payload = {}) {
    const endpoint = `/api/inspections/${encodeURIComponent(String(inspectionIdentifier))}/review`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message:
        data?.message ||
        'Inspection checksheet reviewed and forwarded to Admin.',
      inspection: normalizeInspectionRecord(data?.inspection ?? data),
    };
  },

  // PATCH /api/inspections/{inspection_identifier}/close (PUT / POST fallback)
  async closeInspectionChecksheet(inspectionIdentifier, payload = {}) {
    const endpoint = `/api/inspections/${encodeURIComponent(String(inspectionIdentifier))}/close`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'Inspection checksheet approved and closed.',
      inspection: normalizeInspectionRecord(data?.inspection ?? data),
    };
  },

  // PATCH /api/inspections/{inspection_identifier}/approve (PUT / POST fallback)
  async approveInspectionChecksheet(inspectionIdentifier, payload = {}) {
    const endpoint = `/api/inspections/${encodeURIComponent(String(inspectionIdentifier))}/approve`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'Inspection checksheet approved and closed.',
      inspection: normalizeInspectionRecord(data?.inspection ?? data),
    };
  },

  // PATCH /api/inspections/{inspection_identifier}/reject (PUT / POST fallback)
  async rejectInspectionChecksheet(inspectionIdentifier, payload = {}) {
    const endpoint = `/api/inspections/${encodeURIComponent(String(inspectionIdentifier))}/reject`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'Inspection checksheet rejected.',
      inspection: normalizeInspectionRecord(data?.inspection ?? data),
    };
  },
};

export default inspectionApiService;
