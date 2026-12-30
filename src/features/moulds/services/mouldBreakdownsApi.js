import apiClient from '../../../services/api';
import { extractMouldApiError } from './mouldsApi';

const BREAKDOWNS_BASE = '/api/moulds/breakdowns';
const RCA_BASE = '/api/moulds/rca';

/**
 * Moulds-only Minor/Major downtime threshold (minutes).
 * Maintenance remains 30 minutes and is never affected by this constant.
 */
export const MOULD_MINOR_THRESHOLD_MINUTES = 45;

export { extractMouldApiError };

/**
 * Formats a compact, human-readable Mould breakdown code (e.g. MBD-001),
 * shortening legacy MBD-YYYYMMDD-XXXXX codes via the numeric ID when present.
 */
export const formatShortBreakdownCode = (rawCode, id) => {
  const clean = String(rawCode || '').trim();
  if (clean && /^MBD?-\d{1,6}$/i.test(clean)) {
    return clean.toUpperCase();
  }
  if (id !== undefined && id !== null && String(id).trim() !== '') {
    const num = Number(id);
    if (Number.isFinite(num) && num > 0) {
      return `MBD-${String(num).padStart(3, '0')}`;
    }
    return `MBD-${id}`;
  }
  return clean;
};

/**
 * Formats an unambiguous display label for a mould using part_no + mould_name.
 */
export const formatMouldDisplayLabel = (partNo, mouldName, mouldId) => {
  const cleanPart = String(partNo || '').trim();
  const cleanName = String(mouldName || '').trim();
  if (cleanPart && cleanName) return `${cleanPart} — ${cleanName}`;
  if (cleanPart) return cleanPart;
  if (cleanName) return cleanName;
  return mouldId ? `Mould #${mouldId}` : 'Unknown Mould';
};

/**
 * Normalizes a backend Mould Breakdown record into a consistent frontend shape.
 */
export const normalizeMouldBreakdown = (raw) => {
  if (!raw || typeof raw !== 'object') return null;

  const id = raw.mould_breakdown_id ?? raw.mouldBreakdownId ?? raw.breakdown_id ?? raw.id;
  const mouldId = raw.mould_id ?? raw.mouldId ?? raw.mould?.mould_id ?? null;
  const partNo = raw.part_no ?? raw.partNo ?? raw.mould?.part_no ?? '';
  const mouldName = raw.mould_name ?? raw.mouldName ?? raw.mould?.mould_name ?? '';
  const downtimeMinutes =
    raw.downtime_minutes !== undefined && raw.downtime_minutes !== null
      ? Number(raw.downtime_minutes)
      : raw.downtimeMinutes !== undefined && raw.downtimeMinutes !== null
        ? Number(raw.downtimeMinutes)
        : null;

  const rawBreakdownCode = raw.breakdown_code ?? raw.breakdownCode ?? '';
  const breakdownCode = formatShortBreakdownCode(rawBreakdownCode, id);
  const category =
    raw.category ??
    (downtimeMinutes !== null &&
    downtimeMinutes > MOULD_MINOR_THRESHOLD_MINUTES
      ? 'Major'
      : 'Minor');
  const requiresRca = Boolean(raw.requires_rca ?? raw.requiresRca ?? false);
  const rawSpareParts = Array.isArray(raw.spare_parts_used)
    ? raw.spare_parts_used
    : Array.isArray(raw.sparePartsUsed)
      ? raw.sparePartsUsed
      : [];
  const sparePartsUsed = rawSpareParts.map((sp) => ({
    usage_id: sp.usage_id ?? sp.usageId ?? null,
    part_id: sp.part_id ?? sp.PartId ?? sp.partId ?? null,
    part_name: sp.part_name ?? sp.PartName ?? sp.partName ?? '',
    quantity_used: Number(sp.quantity_used ?? sp.quantityUsed ?? sp.quantity ?? 0),
  }));
  const sparePartsSummary = sparePartsUsed
    .filter((sp) => sp.quantity_used > 0)
    .map((sp) => `${sp.part_name || `Part #${sp.part_id}`} × ${sp.quantity_used}`)
    .join(', ');

  return {
    id,
    mould_breakdown_id: id,
    mouldBreakdownId: id,
    breakdown_code: breakdownCode,
    breakdownCode,
    mould_id: mouldId,
    mouldId,
    part_no: partNo,
    partNo,
    mould_name: mouldName,
    mouldName,
    mouldLabel: formatMouldDisplayLabel(partNo, mouldName, mouldId),
    spare_parts_used: sparePartsUsed,
    sparePartsUsed,
    sparePartsSummary,
    machineId: raw.machine_id ?? raw.machineId ?? null,
    machineNameNo: raw.machine_name_no ?? raw.machineNameNo ?? raw.press_ref ?? '',
    breakdownDate: raw.breakdown_date ?? raw.breakdownDate ?? '',
    shift: raw.shift ?? '',
    raisedAt: raw.raised_at ?? raw.raisedAt ?? null,
    problemDescription: raw.problem_description ?? raw.problemDescription ?? '',
    priority: raw.priority ?? 'Medium',
    complainBy: raw.complain_by ?? raw.complainBy ?? '',
    raisedByUserId: raw.raised_by_user_id ?? raw.raisedByUserId ?? null,
    attendedBy: raw.attended_by ?? raw.attendedBy ?? '',
    assignedEngineerId: raw.assigned_engineer_id ?? raw.assignedEngineerId ?? null,
    correctiveAction: raw.corrective_action ?? raw.correctiveAction ?? '',
    rootCause: raw.root_cause ?? raw.rootCause ?? '',
    preventiveAction: raw.preventive_action ?? raw.preventiveAction ?? '',
    maintenanceRemarks: raw.maintenance_remarks ?? raw.maintenanceRemarks ?? '',
    handoverAt: raw.handover_at ?? raw.handoverAt ?? null,
    resolvedAt: raw.resolved_at ?? raw.resolvedAt ?? null,
    resolvedByUserId: raw.resolved_by_user_id ?? raw.resolvedByUserId ?? null,
    maintenanceInchargeSig:
      raw.maintenance_incharge_sig ?? raw.maintenanceInchargeSig ?? '',
    downtime_minutes: downtimeMinutes,
    downtimeMinutes,
    category,
    requires_rca: requiresRca,
    requiresRca,
    productionInchargeSig:
      raw.production_incharge_sig ?? raw.productionInchargeSig ?? '',
    actualRepairCompletionTime:
      raw.actual_repair_completion_time ?? raw.actualRepairCompletionTime ?? null,
    closedByUserId: raw.closed_by_user_id ?? raw.closedByUserId ?? null,
    closedAt: raw.closed_at ?? raw.closedAt ?? null,
    adminRemarks: raw.admin_remarks ?? raw.adminRemarks ?? '',
    status: raw.status ?? 'Pending Engineer Update',
    is_active: raw.is_active ?? raw.isActive ?? true,
    isActive: raw.is_active ?? raw.isActive ?? true,
    mould_rca_id: raw.mould_rca_id ?? raw.rca_id ?? raw.rca?.mould_rca_id ?? null,
    rcaId: raw.mould_rca_id ?? raw.rca_id ?? raw.rca?.mould_rca_id ?? null,
    rca_code: raw.rca_code ?? raw.rca?.rca_code ?? null,
    rcaCode: raw.rca_code ?? raw.rca?.rca_code ?? null,
    rcaStatus: raw.rca_status ?? raw.rca?.status ?? null,
    createdAt: raw.created_at ?? raw.createdAt ?? null,
    updatedAt: raw.updated_at ?? raw.updatedAt ?? null,
  };
};

/**
 * Normalizes a backend Mould RCA record (STD/QA/F13) into a consistent frontend shape.
 */
export const normalizeMouldRCA = (raw) => {
  if (!raw || typeof raw !== 'object') return null;

  const id = raw.mould_rca_id ?? raw.mouldRcaId ?? raw.rca_id ?? raw.id;
  const breakdownId =
    raw.mould_breakdown_id ?? raw.mouldBreakdownId ?? raw.breakdown_id ?? null;
  const mouldId =
    raw.mould_id ?? raw.mouldId ?? raw.breakdown?.mould_id ?? null;
  const partNo = raw.part_no ?? raw.partNo ?? raw.breakdown?.part_no ?? '';
  const mouldName =
    raw.mould_name ?? raw.mouldName ?? raw.breakdown?.mould_name ?? '';

  const rawImmediate = Array.isArray(raw.immediate_actions)
    ? raw.immediate_actions
    : Array.isArray(raw.immediateActions)
      ? raw.immediateActions
      : [];
  const rawWhy = Array.isArray(raw.why_analysis)
    ? raw.why_analysis
    : Array.isArray(raw.whyAnalysis)
      ? raw.whyAnalysis
      : [];
  const rawCapa = Array.isArray(raw.capa_actions)
    ? raw.capa_actions
    : Array.isArray(raw.capaActions)
      ? raw.capaActions
      : [];
  const rawDocs = Array.isArray(raw.document_checks)
    ? raw.document_checks
    : Array.isArray(raw.documentChecks)
      ? raw.documentChecks
      : [];
  const rawRevs = Array.isArray(raw.revisions) ? raw.revisions : [];

  return {
    id,
    mouldRcaId: id,
    rcaCode: raw.rca_code ?? raw.rcaCode ?? (id ? `MRCA-${id}` : ''),
    mouldBreakdownId: breakdownId,
    breakdownCode: formatShortBreakdownCode(
      raw.breakdown_code ?? raw.breakdownCode ?? raw.breakdown?.breakdown_code ?? '',
      breakdownId
    ),
    mouldId,
    partNo,
    mouldName,
    mouldLabel: formatMouldDisplayLabel(partNo, mouldName, mouldId),
    docNo: raw.doc_no ?? raw.docNo ?? 'STD/QA/F13',
    revNo: raw.rev_no ?? raw.revNo ?? '01',
    revDate: raw.rev_date ?? raw.revDate ?? '',
    problemDescription: raw.problem_description ?? raw.problemDescription ?? '',
    dateOfOccurrence: raw.date_of_occurrence ?? raw.dateOfOccurrence ?? '',
    foundAt: raw.found_at ?? raw.foundAt ?? 'INPROCESS',
    foundAtOther: raw.found_at_other ?? raw.foundAtOther ?? '',
    teamMembers: raw.team_members ?? raw.teamMembers ?? '',
    problemImageUrl: raw.problem_image_url ?? raw.problemImageUrl ?? '',
    problemImagePublicId:
      raw.problem_image_public_id ?? raw.problemImagePublicId ?? '',
    effectivenessMonth1:
      raw.effectiveness_month_1 ?? raw.effectivenessMonth1 ?? '',
    effectivenessMonth2:
      raw.effectiveness_month_2 ?? raw.effectivenessMonth2 ?? '',
    effectivenessMonth3:
      raw.effectiveness_month_3 ?? raw.effectivenessMonth3 ?? '',
    horizontalDeployment:
      raw.horizontal_deployment ?? raw.horizontalDeployment ?? '',
    status: raw.status ?? 'DRAFT',
    preparedByName: raw.prepared_by_name ?? raw.preparedByName ?? '',
    preparedAt: raw.prepared_at ?? raw.preparedAt ?? null,
    verifiedByName: raw.verified_by_name ?? raw.verifiedByName ?? '',
    verifiedAt: raw.verified_at ?? raw.verifiedAt ?? null,
    approvedByName: raw.approved_by_name ?? raw.approvedByName ?? '',
    approvedAt: raw.approved_at ?? raw.approvedAt ?? null,
    closedAt: raw.closed_at ?? raw.closedAt ?? null,
    adminRemarks: raw.admin_remarks ?? raw.adminRemarks ?? '',
    rejectionReason:
      raw.rejection_reason ??
      raw.rejectionReason ??
      (raw.status === 'REJECTED' ? raw.admin_remarks ?? '' : ''),
    isActive: raw.is_active ?? raw.isActive ?? true,
    createdAt: raw.created_at ?? raw.createdAt ?? null,
    updatedAt: raw.updated_at ?? raw.updatedAt ?? null,
    immediateActions: rawImmediate.map((a, idx) => ({
      s_no: a.s_no ?? idx + 1,
      immediate_action: a.immediate_action ?? a.immediateAction ?? '',
      responsibility: a.responsibility ?? '',
      action_date: a.action_date ?? a.actionDate ?? '',
    })),
    whyAnalysis: rawWhy.map((w) => ({
      analysis_type: w.analysis_type ?? w.analysisType ?? 'OCCURRENCE',
      why_level: Number(w.why_level ?? w.whyLevel ?? 1),
      reason_text: w.reason_text ?? w.reasonText ?? '',
    })),
    capaActions: rawCapa.map((c, idx) => ({
      s_no: c.s_no ?? idx + 1,
      capa_description: c.capa_description ?? c.capaDescription ?? '',
      responsibility: c.responsibility ?? '',
      target_date: c.target_date ?? c.targetDate ?? '',
    })),
    documentChecks: rawDocs.map((d) => ({
      document_name: d.document_name ?? d.documentName ?? '',
      standardization_desc:
        d.standardization_desc ?? d.standardizationDesc ?? '',
      target_date: d.target_date ?? d.targetDate ?? '',
      status: d.status ?? 'OPEN',
    })),
    revisions: rawRevs.map((r) => ({
      revision_no: r.revision_no ?? r.revisionNo ?? '',
      revision_details: r.revision_details ?? r.revisionDetails ?? '',
      revision_date: r.revision_date ?? r.revisionDate ?? '',
      revised_by: r.revised_by ?? r.revisedBy ?? '',
      approved_by: r.approved_by ?? r.approvedBy ?? '',
    })),
  };
};

// ============================================================================
// Mould Breakdowns Endpoints (/api/moulds/breakdowns)
// ============================================================================

export const listMouldBreakdowns = async ({
  search = '',
  status = '',
  category = '',
  requiresRca = '',
  mouldId = '',
  includeInactive = false,
  page = 1,
  pageSize = 200,
  signal,
} = {}) => {
  const params = new URLSearchParams();
  if (search && search.trim()) params.set('search', search.trim());
  if (status) params.set('status', status);
  if (category) params.set('category', category);
  if (requiresRca !== '' && requiresRca !== null && requiresRca !== undefined) {
    params.set('requires_rca', String(requiresRca));
  }
  if (mouldId) params.set('mould_id', String(mouldId));
  if (includeInactive) params.set('include_inactive', 'true');
  if (page) params.set('page', String(page));
  if (pageSize) params.set('page_size', String(pageSize));

  const qs = params.toString();
  const response = await apiClient.get(
    qs ? `${BREAKDOWNS_BASE}?${qs}` : BREAKDOWNS_BASE,
    { signal }
  );

  const rawItems = Array.isArray(response?.items)
    ? response.items
    : Array.isArray(response?.data)
      ? response.data
      : Array.isArray(response)
        ? response
        : [];

  const items = rawItems.map(normalizeMouldBreakdown).filter(Boolean);
  return {
    items,
    total: typeof response?.total === 'number' ? response.total : items.length,
    page: response?.page ?? page,
    pageSize: response?.page_size ?? pageSize,
  };
};

export const getMouldBreakdownById = async (identifier, { signal } = {}) => {
  const response = await apiClient.get(
    `${BREAKDOWNS_BASE}/${encodeURIComponent(identifier)}`,
    { signal }
  );
  return normalizeMouldBreakdown(response?.data ?? response);
};

export const createMouldBreakdown = async (payload) => {
  const response = await apiClient.post(BREAKDOWNS_BASE, payload);
  return {
    breakdown: normalizeMouldBreakdown(response?.data ?? response),
    message: response?.message || 'Mould breakdown reported successfully.',
  };
};

export const updateMouldBreakdown = async (identifier, payload) => {
  const response = await apiClient.put(
    `${BREAKDOWNS_BASE}/${encodeURIComponent(identifier)}`,
    payload
  );
  return {
    breakdown: normalizeMouldBreakdown(response?.data ?? response),
    message: response?.message || 'Mould breakdown updated successfully.',
  };
};

export const resolveMouldBreakdown = async (identifier, payload) => {
  const response = await apiClient.put(
    `${BREAKDOWNS_BASE}/${encodeURIComponent(identifier)}/resolve`,
    payload
  );
  return {
    breakdown: normalizeMouldBreakdown(response?.data ?? response),
    message: response?.message || 'Repair update recorded successfully.',
  };
};

export const closeMouldBreakdown = async (identifier, payload = {}) => {
  const response = await apiClient.put(
    `${BREAKDOWNS_BASE}/${encodeURIComponent(identifier)}/close`,
    payload
  );
  return {
    breakdown: normalizeMouldBreakdown(response?.data ?? response),
    message: response?.message || 'Mould breakdown closed successfully.',
  };
};

export const deleteMouldBreakdown = async (identifier) => {
  const response = await apiClient.delete(
    `${BREAKDOWNS_BASE}/${encodeURIComponent(identifier)}`
  );
  return {
    success: Boolean(response?.success ?? true),
    message: response?.message || 'Mould breakdown deleted successfully.',
  };
};

// ============================================================================
// Mould RCA Endpoints (/api/moulds/rca)
// ============================================================================

export const listMouldRCAs = async ({
  search = '',
  status = '',
  mouldId = '',
  includeInactive = false,
  page = 1,
  pageSize = 200,
  signal,
} = {}) => {
  const params = new URLSearchParams();
  if (search && search.trim()) params.set('search', search.trim());
  if (status) params.set('status', status);
  if (mouldId) params.set('mould_id', String(mouldId));
  if (includeInactive) params.set('include_inactive', 'true');
  if (page) params.set('page', String(page));
  if (pageSize) params.set('page_size', String(pageSize));

  const qs = params.toString();
  const response = await apiClient.get(qs ? `${RCA_BASE}?${qs}` : RCA_BASE, {
    signal,
  });

  const rawItems = Array.isArray(response?.items)
    ? response.items
    : Array.isArray(response?.data)
      ? response.data
      : Array.isArray(response)
        ? response
        : [];

  const items = rawItems.map(normalizeMouldRCA).filter(Boolean);
  return {
    items,
    total: typeof response?.total === 'number' ? response.total : items.length,
    page: response?.page ?? page,
    pageSize: response?.page_size ?? pageSize,
  };
};

export const getMouldRCAById = async (identifier, { signal } = {}) => {
  const response = await apiClient.get(
    `${RCA_BASE}/${encodeURIComponent(identifier)}`,
    { signal }
  );
  return normalizeMouldRCA(response?.data ?? response);
};

export const getMouldRCAByBreakdown = async (
  breakdownIdentifier,
  { signal } = {}
) => {
  const response = await apiClient.get(
    `${RCA_BASE}/by-breakdown/${encodeURIComponent(breakdownIdentifier)}`,
    { signal }
  );
  return normalizeMouldRCA(response?.data ?? response);
};

export const createMouldRCA = async (payload) => {
  const response = await apiClient.post(RCA_BASE, payload);
  return {
    rca: normalizeMouldRCA(response?.data ?? response),
    message: response?.message || 'Mould RCA saved successfully.',
  };
};

export const updateMouldRCA = async (identifier, payload) => {
  const response = await apiClient.put(
    `${RCA_BASE}/${encodeURIComponent(identifier)}`,
    payload
  );
  return {
    rca: normalizeMouldRCA(response?.data ?? response),
    message: response?.message || 'Mould RCA updated successfully.',
  };
};

export const patchMouldRCA = async (identifier, payload) => {
  const response = await apiClient.patch(
    `${RCA_BASE}/${encodeURIComponent(identifier)}`,
    payload
  );
  return {
    rca: normalizeMouldRCA(response?.data ?? response),
    message: response?.message || 'Mould RCA updated successfully.',
  };
};

export const deleteMouldRCA = async (identifier) => {
  const response = await apiClient.delete(
    `${RCA_BASE}/${encodeURIComponent(identifier)}`
  );
  return {
    success: Boolean(response?.success ?? true),
    message: response?.message || 'Mould RCA deleted successfully.',
  };
};

export const submitMouldRCA = async (identifier, payload = {}) => {
  const response = await apiClient.post(
    `${RCA_BASE}/${encodeURIComponent(identifier)}/submit`,
    payload
  );
  return {
    rca: normalizeMouldRCA(response?.data ?? response),
    message: response?.message || 'Mould RCA submitted for review.',
  };
};

export const verifyMouldRCA = async (identifier, payload = {}) => {
  const response = await apiClient.put(
    `${RCA_BASE}/${encodeURIComponent(identifier)}/verify`,
    payload
  );
  return {
    rca: normalizeMouldRCA(response?.data ?? response),
    message: response?.message || 'Mould RCA verified.',
  };
};

export const rejectMouldRCA = async (identifier, payload) => {
  const response = await apiClient.post(
    `${RCA_BASE}/${encodeURIComponent(identifier)}/reject`,
    payload
  );
  return {
    rca: normalizeMouldRCA(response?.data ?? response),
    message: response?.message || 'Mould RCA rejected.',
  };
};

export const approveMouldRCA = async (identifier, payload = {}) => {
  const response = await apiClient.post(
    `${RCA_BASE}/${encodeURIComponent(identifier)}/approve`,
    payload
  );
  return {
    rca: normalizeMouldRCA(response?.data ?? response),
    message:
      response?.message ||
      'Mould RCA approved & closed. Production Engineer sign-off unlocked.',
  };
};

export const closeMouldRCA = async (identifier, payload = {}) => {
  const response = await apiClient.put(
    `${RCA_BASE}/${encodeURIComponent(identifier)}/close`,
    payload
  );
  return {
    rca: normalizeMouldRCA(response?.data ?? response),
    message: response?.message || 'Mould RCA closed and parent breakdown synced.',
  };
};

export const uploadMouldRCAImage = async (identifier, file) => {
  const formData = new FormData();
  formData.append('file', file);
  const response = await apiClient.post(
    `${RCA_BASE}/${encodeURIComponent(identifier)}/upload-image`,
    formData
  );
  const data = response?.data ?? response;
  return {
    imageUrl: data?.problem_image_url ?? data?.image_url ?? data?.url ?? '',
    publicId:
      data?.problem_image_public_id ?? data?.public_id ?? '',
    rca: data?.mould_rca_id || data?.rca_id ? normalizeMouldRCA(data) : null,
    message: response?.message || 'Problem sketch/photo uploaded successfully.',
  };
};
