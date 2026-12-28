import apiClient from '../../../services/api';

const buildQueryString = (params = {}) => {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      searchParams.set(key, String(value).trim());
    }
  });
  const qs = searchParams.toString();
  return qs ? `?${qs}` : '';
};

export const extractBreakdownApiError = (
  err,
  fallbackMessage = 'Unable to complete breakdown request.'
) => {
  if (err?.statusCode === 401) {
    return 'Your session has expired or you are not authorized. Please sign in again.';
  }
  const detail = err?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail.trim();
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const messages = detail
      .map((item) => {
        if (typeof item === 'string') return item;
        const field = Array.isArray(item?.loc)
          ? item.loc[item.loc.length - 1]
          : '';
        return field ? `${field}: ${item?.msg || 'Invalid value'}` : item?.msg;
      })
      .filter(Boolean);
    if (messages.length > 0) return messages.join(' • ');
  }
  if (err?.data?.message) return String(err.data.message);
  if (err?.message) return String(err.message);
  return fallbackMessage;
};

export const normalizeBreakdown = (raw) => {
  if (!raw || typeof raw !== 'object') return null;

  const code =
    raw.breakdownId ||
    raw.id ||
    (raw.breakdown_id != null ? String(raw.breakdown_id) : '');
  const date = raw.date || raw.breakdownDate || '';
  const startTime = raw.startTime || raw.breakdownStartTime || '';
  const time =
    raw.time ||
    (String(startTime).includes('T')
      ? String(startTime).split('T')[1].slice(0, 5)
      : '00:00');
  const machineId = raw.machineId ?? raw.machine_id ?? '';
  const machineName = raw.machineName ?? '';
  const machineSrNo = raw.machineSrNo ?? '';
  const machineNameNo =
    raw.machineNameNo ||
    (machineId && machineName
      ? `${machineId} — ${machineName}${machineSrNo ? ` (SR No: ${machineSrNo})` : ''}`
      : machineName || String(machineId || ''));
  const downtimeMinutes = raw.downtimeMinutes ?? raw.downtime_minutes ?? null;
  const requiresRca = Boolean(raw.requiresRca ?? raw.requires_rca);

  const rawSpareParts = Array.isArray(raw.sparePartsUsed)
    ? raw.sparePartsUsed
    : Array.isArray(raw.spare_parts_used)
      ? raw.spare_parts_used
      : [];
  const sparePartsUsed = rawSpareParts
    .filter((sp) => sp && typeof sp === 'object')
    .map((sp) => {
      const partId = sp.partId ?? sp.PartId ?? sp.part_id ?? null;
      const partCode = String(
        sp.partCode ?? sp.part_code ?? (partId != null ? partId : '')
      ).trim();
      const partName = String(
        sp.partName ?? sp.PartName ?? sp.part_name ?? sp.name ?? partCode
      ).trim();
      const quantityUsed = Number(
        sp.quantityUsed ?? sp.quantity_used ?? sp.quantity ?? sp.qty ?? 0
      );
      return {
        usageId: sp.usage_id ?? sp.usageId ?? null,
        partId,
        PartId: partId,
        partCode,
        partName,
        PartName: partName,
        quantityUsed,
        quantity_used: quantityUsed,
        unit: sp.unit || 'pcs',
      };
    })
    .filter((sp) => sp.partCode && sp.quantityUsed > 0);
  const rootCauseVal = raw.rootCause ?? raw.root_cause ?? '';
  const preventiveActionVal =
    raw.preventiveAction ?? raw.preventive_action ?? '';
  const handoverDateTimeVal =
    raw.handoverDateTime ||
    raw.handover_at ||
    raw.machineHandoverTime ||
    '';
  const machineStartTimeVal =
    raw.machineStartTime ??
    raw.machine_start_time ??
    raw.startMachineTime ??
    raw.start_machine_time ??
    '';

  return {
    ...raw,
    breakdown_id: raw.breakdown_id ?? null,
    id: code,
    breakdownId: code,
    machineId,
    machineName,
    mainMachine: raw.mainMachine || '',
    machineSrNo,
    subMachineId: raw.subMachineId ?? raw.sub_machine_id ?? null,
    subMachineName: raw.subMachineName ?? '',
    subCategory: raw.subCategory ?? '',
    machineNameNo,
    date,
    time,
    startTime,
    breakdownDate: date,
    breakdownStartTime: startTime,
    raised_at: raw.raised_at || null,
    problemDescription: raw.problemDescription || '',
    priority: raw.priority || 'Medium',
    complainBy: raw.complainBy || '',
    raised_by_user_id: raw.raised_by_user_id ?? null,
    raisedByUser: raw.raisedByUser ?? null,
    attendedBy:
      raw.attendedBy ?? raw.attended_by ?? raw.attendedEngineer ?? '',
    assignedEngineer:
      raw.assignedEngineer ||
      raw.attendedBy ||
      raw.attended_by ||
      raw.attendedEngineer ||
      'Unassigned',
    assigned_engineer_id: raw.assigned_engineer_id ?? null,
    assignedEngineerUser: raw.assignedEngineerUser ?? null,
    correctiveAction: raw.correctiveAction ?? raw.corrective_action ?? '',
    rootCause: rootCauseVal,
    root_cause: rootCauseVal,
    preventiveAction: preventiveActionVal,
    preventive_action: preventiveActionVal,
    sparePartsUsed,
    spare_parts_used: sparePartsUsed,
    maintenanceRemarks: raw.maintenanceRemarks ?? '',
    handoverDateTime: handoverDateTimeVal,
    handover_at: raw.handover_at || null,
    machineHandoverTime: raw.machineHandoverTime || null,
    startMachineTime: machineStartTimeVal,
    machineStartTime: machineStartTimeVal,
    machine_start_time: machineStartTimeVal,
    resolved_at: raw.resolved_at || null,
    resolved_by_user_id: raw.resolved_by_user_id ?? null,
    resolvedByUser: raw.resolvedByUser ?? null,
    maintenanceInchargeSig: raw.maintenanceInchargeSig || '',
    downtimeMinutes,
    downtime_minutes: downtimeMinutes,
    category: raw.category === 'Major' || requiresRca ? 'Major' : 'Minor',
    requiresRca,
    requires_rca: requiresRca,
    productionInchargeSig: raw.productionInchargeSig || '',
    actualRepairCompletionTime: raw.actualRepairCompletionTime || '',
    closed_by_user_id: raw.closed_by_user_id ?? null,
    closedBy: raw.closedBy || '',
    closedByUser: raw.closedByUser ?? null,
    closed_at: raw.closed_at || null,
    closedAt: raw.closedAt || '',
    adminRemarks: raw.adminRemarks || '',
    status: raw.status || 'Pending Engineer Update',
    rca: raw.rca || null,
  };
};

export const breakdownService = {
  // GET /api/breakdowns
  async fetchBreakdowns(params = {}) {
    const qs = buildQueryString({ page_size: 500, ...params });
    const data = await apiClient.get(`/api/breakdowns${qs}`);
    const list = Array.isArray(data?.breakdowns)
      ? data.breakdowns.map(normalizeBreakdown).filter(Boolean)
      : [];
    return {
      breakdowns: list,
      total: data?.total ?? list.length,
      page: data?.page ?? 1,
      page_size: data?.page_size ?? 500,
      total_pages: data?.total_pages ?? 1,
    };
  },

  // GET /api/breakdowns/{breakdown_identifier}
  async fetchBreakdownById(breakdownIdentifier) {
    const data = await apiClient.get(
      `/api/breakdowns/${encodeURIComponent(String(breakdownIdentifier))}`
    );
    return normalizeBreakdown(data?.breakdown ?? data);
  },

  // POST /api/breakdowns
  async createBreakdown(payload) {
    const data = await apiClient.post('/api/breakdowns', payload);
    return {
      message: data?.message || 'Breakdown raised successfully.',
      breakdown: normalizeBreakdown(data?.breakdown ?? data),
    };
  },

  // PATCH /api/breakdowns/{breakdown_identifier}/resolve (with PUT fallback)
  async resolveBreakdown(breakdownIdentifier, payload) {
    const endpoint = `/api/breakdowns/${encodeURIComponent(String(breakdownIdentifier))}/resolve`;
    let data;
    try {
      data = await apiClient.patch(endpoint, payload);
    } catch (err) {
      if (err?.statusCode === 405) {
        data = await apiClient.put(endpoint, payload);
      } else {
        throw err;
      }
    }
    return {
      message: data?.message || 'Breakdown repair submitted.',
      breakdown: normalizeBreakdown(data?.breakdown ?? data),
    };
  },

  // PATCH /api/breakdowns/{breakdown_identifier}/close (with PUT fallback)
  async closeBreakdown(breakdownIdentifier, payload = {}) {
    const endpoint = `/api/breakdowns/${encodeURIComponent(String(breakdownIdentifier))}/close`;
    let data;
    try {
      data = await apiClient.patch(endpoint, payload);
    } catch (err) {
      if (err?.statusCode === 405) {
        data = await apiClient.put(endpoint, payload);
      } else {
        throw err;
      }
    }
    return {
      message: data?.message || 'Breakdown sign-off / closure processed.',
      breakdown: normalizeBreakdown(data?.breakdown ?? data),
    };
  },

  // PUT /api/breakdowns/{breakdown_identifier}
  async updateBreakdown(breakdownIdentifier, payload) {
    const data = await apiClient.put(
      `/api/breakdowns/${encodeURIComponent(String(breakdownIdentifier))}`,
      payload
    );
    return {
      message: data?.message || 'Breakdown updated successfully.',
      breakdown: normalizeBreakdown(data?.breakdown ?? data),
    };
  },

  // DELETE /api/breakdowns/{breakdown_identifier}
  async deleteBreakdown(breakdownIdentifier) {
    const data = await apiClient.delete(
      `/api/breakdowns/${encodeURIComponent(String(breakdownIdentifier))}`
    );
    return {
      message: data?.message || 'Breakdown deleted successfully.',
      deletedBreakdownId: data?.deletedBreakdownId ?? null,
      deletedBreakdownCode: data?.deletedBreakdownCode ?? String(breakdownIdentifier),
    };
  },
};

export default breakdownService;
