import apiClient from '../../services/api';
import { createDefaultProblemAnalysisSheet } from './problemAnalysisSheetData';

const STATUS_DISPLAY_MAP = {
  DRAFT: 'Draft',
  PENDING_REVIEW: 'Pending Admin Review',
  OPEN: 'Open',
  CLOSED: 'Closed',
};

const DEFAULT_DOC_ROWS = [
  { processDocument: 'PFD', description: '', targetDate: '', status: '' },
  { processDocument: 'PFMEA', description: '', targetDate: '', status: '' },
  { processDocument: 'PCS', description: '', targetDate: '', status: '' },
  { processDocument: 'SOP/ WI', description: '', targetDate: '', status: '' },
  {
    processDocument: 'Standard Process Parameter Sheet',
    description: '',
    targetDate: '',
    status: '',
  },
  { processDocument: '', description: '', targetDate: '', status: '' },
  { processDocument: '', description: '', targetDate: '', status: '' },
];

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

export const extractRcaApiError = (
  err,
  fallbackMessage = 'Unable to complete RCA request.'
) => {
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

const padRows = (rows, minLen, factory) => {
  const list = Array.isArray(rows) ? rows.map((r) => ({ ...r })) : [];
  while (list.length < minLen) {
    list.push(factory(list.length));
  }
  return list;
};

const normalizeSheetFromBackend = (raw) => {
  const base = createDefaultProblemAnalysisSheet();
  const src = raw?.problem_analysis_sheet || raw?.problemAnalysisSheet || null;
  if (!src || typeof src !== 'object') {
    return {
      ...base,
      problemDescription: raw?.problem_description || '',
      dateOfOccurrence: raw?.date_of_occurrence || '',
      teamMembers: raw?.team_members || '',
      photoLeftUrl: raw?.problem_image_url || null,
      horizontalDeployment: raw?.horizontal_deployment || '',
      preparedBy: raw?.prepared_by_name || raw?.prepared_by_user?.full_name || '',
      verifiedByHod: raw?.verified_by_name || raw?.verified_by_user?.full_name || '',
      approvedByQaHod: raw?.approved_by_name || raw?.approved_by_user?.full_name || '',
    };
  }

  const rawDocs = Array.isArray(src.verificationCheckpoints)
    ? src.verificationCheckpoints
    : [];
  const mergedDocs =
    rawDocs.length > 0
      ? padRows(rawDocs, 7, () => ({
          processDocument: '',
          description: '',
          targetDate: '',
          status: '',
        }))
      : DEFAULT_DOC_ROWS.map((r) => ({ ...r }));

  return {
    ...base,
    ...src,
    docNo: src.docNo
      ? String(src.docNo).toLowerCase().startsWith('doc')
        ? src.docNo
        : `Doc. No.- ${src.docNo}`
      : base.docNo,
    revNo: src.revNo
      ? String(src.revNo).toLowerCase().startsWith('rev')
        ? src.revNo
        : `Rev.No.- ${src.revNo}`
      : base.revNo,
    revDate: src.revDate
      ? String(src.revDate).toLowerCase().startsWith('rev')
        ? src.revDate
        : `Rev. Date- ${src.revDate}`
      : base.revDate,
    foundAt: {
      ...base.foundAt,
      ...(src.foundAt && typeof src.foundAt === 'object' ? src.foundAt : {}),
    },
    photoLeftUrl: raw?.problem_image_url || src.photoLeftUrl || null,
    photoRightUrl: src.photoRightUrl || null,
    immediateActions: padRows(src.immediateActions, 5, () => ({
      sno: '',
      action: '',
      responsibility: '',
      date: '',
    })),
    fiveWhy: {
      occurrence: [0, 1, 2, 3, 4].map(
        (i) => src.fiveWhy?.occurrence?.[i] || ''
      ),
      outflow: [0, 1, 2, 3, 4].map((i) => src.fiveWhy?.outflow?.[i] || ''),
    },
    capaActions: padRows(src.capaActions, 7, () => ({
      sno: '',
      action: '',
      responsibility: '',
      date: '',
    })),
    verificationCheckpoints: mergedDocs,
    effectivenessCheck: {
      ...base.effectivenessCheck,
      ...(src.effectivenessCheck || {}),
    },
    revisionRowYellow: {
      ...base.revisionRowYellow,
      ...(src.revisionRowYellow || {}),
    },
    revisionRowCurrent: {
      ...base.revisionRowCurrent,
      ...(src.revisionRowCurrent || {}),
    },
  };
};

export const normalizeRcaReport = (raw) => {
  if (!raw || typeof raw !== 'object') return null;

  const rcaCode =
    raw.rca_code || raw.rcaId || (raw.rca_id != null ? String(raw.rca_id) : '');
  const breakdownCode =
    raw.breakdown_code ||
    raw.breakdown?.breakdown_code ||
    raw.breakdownId ||
    (raw.breakdown_id != null ? String(raw.breakdown_id) : '');
  const rawStatus = String(raw.status || 'PENDING_REVIEW').toUpperCase();
  const displayStatus =
    raw.status_display || STATUS_DISPLAY_MAP[rawStatus] || raw.status || 'Pending Admin Review';
  const sheet = normalizeSheetFromBackend(raw);

  const occurrenceWhys = sheet.fiveWhy?.occurrence || [];
  const firstImm = sheet.immediateActions?.find((a) => a.action) || null;
  const firstCapa = sheet.capaActions?.find((a) => a.action) || null;
  const submissionDate = raw.prepared_at
    ? String(raw.prepared_at).slice(0, 10)
    : raw.date_of_occurrence || '';

  return {
    ...raw,
    rca_id: raw.rca_id ?? null,
    rca_code: rcaCode,
    rcaId: rcaCode,
    breakdown_id: raw.breakdown_id ?? raw.breakdown?.breakdown_id ?? null,
    breakdownId: breakdownCode,
    rawStatus,
    status: displayStatus,
    productName: raw.breakdown?.machine_name || '',
    machineId: raw.breakdown?.machine_id ?? '',
    machineName: raw.breakdown?.machine_name || '',
    breakdownDate: raw.breakdown?.breakdown_date || raw.date_of_occurrence || '',
    assignedEngineer:
      raw.breakdown?.attended_by ||
      raw.prepared_by_name ||
      raw.prepared_by_user?.full_name ||
      '',
    submittedBy:
      raw.prepared_by_name || raw.prepared_by_user?.full_name || '',
    submissionDate,
    targetDate: firstCapa?.date || raw.date_of_occurrence || '',
    problemDescription: raw.problem_description || sheet.problemDescription || '',
    why1: occurrenceWhys[0] || '',
    why2: occurrenceWhys[1] || '',
    why3: occurrenceWhys[2] || '',
    why4: occurrenceWhys[3] || '',
    finalRootCause: occurrenceWhys[4] || occurrenceWhys[0] || '',
    temporaryCountermeasure: firstImm?.action || '',
    permanentCountermeasure: (sheet.capaActions || [])
      .map((c) => c.action)
      .filter(Boolean)
      .join('\n'),
    responsiblePerson: firstImm?.responsibility || firstCapa?.responsibility || '',
    preventionPlan: raw.horizontal_deployment || sheet.horizontalDeployment || '',
    problemImageUrl: raw.problem_image_url || sheet.photoLeftUrl || null,
    verifiedByName:
      raw.verified_by_name || raw.verified_by_user?.full_name || '',
    verifiedAt: raw.verified_at || '',
    approvedByName:
      raw.approved_by_name || raw.approved_by_user?.full_name || '',
    approvedAt: raw.approved_at || '',
    closedBy:
      raw.closed_by_user?.full_name ||
      raw.approved_by_name ||
      '',
    closedAt: raw.closed_at || '',
    adminRemarks: raw.admin_remarks || '',
    breakdown: raw.breakdown || null,
    problemAnalysisSheet: sheet,
  };
};

export const buildRcaApiPayload = ({
  breakdownId,
  sheet,
  mode = 'Submit',
  preparedByName,
}) => {
  const status = mode === 'Draft' ? 'DRAFT' : 'PENDING_REVIEW';
  const safeSheet = sheet || createDefaultProblemAnalysisSheet();

  // Only include document_checks rows that have a document_name
  const cleanedDocs = (safeSheet.verificationCheckpoints || [])
    .filter((row) => String(row?.processDocument || '').trim() !== '')
    .map((row) => ({
      processDocument: String(row.processDocument || '').trim(),
      description: String(row.description || '').trim() || null,
      targetDate: String(row.targetDate || '').trim() || null,
      status: String(row.status || '').trim() || 'OPEN',
    }));

  const cleanedImmediate = (safeSheet.immediateActions || [])
    .filter((row) => String(row?.action || '').trim() !== '')
    .map((row, idx) => ({
      sno: String(row.sno || '').trim() || String(idx + 1),
      action: String(row.action || '').trim(),
      responsibility: String(row.responsibility || '').trim() || null,
      date: String(row.date || '').trim() || null,
    }));

  const cleanedCapa = (safeSheet.capaActions || [])
    .filter((row) => String(row?.action || '').trim() !== '')
    .map((row, idx) => ({
      sno: String(row.sno || '').trim() || String(idx + 1),
      action: String(row.action || '').trim(),
      responsibility: String(row.responsibility || '').trim() || null,
      date: String(row.date || '').trim() || null,
    }));

  const payload = {
    status,
    problemAnalysisSheet: {
      ...safeSheet,
      preparedBy:
        String(safeSheet.preparedBy || '').trim() || preparedByName || '',
      immediateActions: cleanedImmediate,
      capaActions: cleanedCapa,
      verificationCheckpoints: cleanedDocs,
    },
  };

  if (breakdownId !== undefined && breakdownId !== null && String(breakdownId).trim() !== '') {
    payload.breakdown_id = breakdownId;
  }

  return payload;
};

export const rcaService = {
  // GET /api/rca
  async fetchRcaList(params = {}) {
    const qs = buildQueryString({ page_size: 200, ...params });
    const data = await apiClient.get(`/api/rca${qs}`);
    const list = Array.isArray(data?.rca_list)
      ? data.rca_list.map(normalizeRcaReport).filter(Boolean)
      : [];
    return {
      rcaList: list,
      total: data?.total ?? list.length,
      page: data?.page ?? 1,
      page_size: data?.page_size ?? 200,
      total_pages: data?.total_pages ?? 1,
    };
  },

  // GET /api/rca/{rca_identifier}
  async fetchRcaById(rcaIdentifier) {
    const data = await apiClient.get(
      `/api/rca/${encodeURIComponent(String(rcaIdentifier))}`
    );
    return normalizeRcaReport(data?.rca ?? data);
  },

  // GET /api/rca/by-breakdown/{breakdown_identifier}
  async fetchRcaByBreakdown(breakdownIdentifier) {
    try {
      const data = await apiClient.get(
        `/api/rca/by-breakdown/${encodeURIComponent(String(breakdownIdentifier))}`
      );
      return normalizeRcaReport(data?.rca ?? data);
    } catch (err) {
      if (err?.statusCode === 404) {
        return null;
      }
      throw err;
    }
  },

  // POST /api/rca
  async createRca(payload) {
    const data = await apiClient.post('/api/rca', payload);
    return {
      message: data?.message || 'RCA sheet saved successfully.',
      rca: normalizeRcaReport(data?.rca ?? data),
    };
  },

  // PUT /api/rca/{rca_identifier}
  async updateRca(rcaIdentifier, payload) {
    const data = await apiClient.put(
      `/api/rca/${encodeURIComponent(String(rcaIdentifier))}`,
      payload
    );
    return {
      message: data?.message || 'RCA sheet updated successfully.',
      rca: normalizeRcaReport(data?.rca ?? data),
    };
  },

  // POST /api/rca/{rca_identifier}/upload-image
  async uploadRcaImage(rcaIdentifier, file) {
    const formData = new FormData();
    formData.append('file', file);
    const data = await apiClient.post(
      `/api/rca/${encodeURIComponent(String(rcaIdentifier))}/upload-image`,
      formData
    );
    return {
      message: data?.message || 'Problem image uploaded successfully.',
      problemImageUrl: data?.problem_image_url || data?.rca?.problem_image_url || null,
      rca: normalizeRcaReport(data?.rca ?? null),
    };
  },

  // PATCH /api/rca/{rca_identifier}/verify
  async verifyRca(rcaIdentifier, payload = {}) {
    const data = await apiClient.patch(
      `/api/rca/${encodeURIComponent(String(rcaIdentifier))}/verify`,
      payload
    );
    return {
      message: data?.message || 'RCA verification recorded.',
      rca: normalizeRcaReport(data?.rca ?? data),
    };
  },

  // PATCH /api/rca/{rca_identifier}/close
  async closeRca(rcaIdentifier, payload = {}) {
    const data = await apiClient.patch(
      `/api/rca/${encodeURIComponent(String(rcaIdentifier))}/close`,
      payload
    );
    return {
      message: data?.message || 'RCA approved and closed.',
      rca: normalizeRcaReport(data?.rca ?? data),
    };
  },
};

export default rcaService;
