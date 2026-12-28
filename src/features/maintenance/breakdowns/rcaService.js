import apiClient, { API_BASE_URL } from '../../../services/api';
import { createDefaultProblemAnalysisSheet } from './problemAnalysisSheetData';

const STATUS_DISPLAY_MAP = {
  DRAFT: 'Draft',
  PENDING_REVIEW: 'Pending Admin Review',
  OPEN: 'Open',
  REJECTED: 'Rejected',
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
  { processDocument: 'Others', description: '', targetDate: '', status: '' },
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

const normalizeImageUrl = (rawVal) => {
  if (!rawVal) return null;
  if (typeof rawVal === 'object') {
    const nested =
      rawVal.problem_image_url ??
      rawVal.problemImageUrl ??
      rawVal.cloudinary_url ??
      rawVal.cloudinaryUrl ??
      rawVal.secure_url ??
      rawVal.secureUrl ??
      rawVal.image_url ??
      rawVal.imageUrl ??
      rawVal.url ??
      rawVal.src ??
      null;
    return normalizeImageUrl(nested);
  }
  const str = String(rawVal).trim();
  if (!str || str === 'null' || str === 'undefined' || str.startsWith('blob:')) {
    return null;
  }
  if (/^https?:\/\//i.test(str) || str.startsWith('data:image/')) {
    return str;
  }
  if (str.startsWith('/')) {
    return `${API_BASE_URL}${str}`;
  }
  return str;
};

export const extractRcaImageUrls = (raw) => {
  if (!raw || typeof raw !== 'object') return [];
  const root = raw.data && typeof raw.data === 'object' ? raw.data : raw;
  const nestedRca = root.rca && typeof root.rca === 'object' ? root.rca : null;
  const sheet =
    root.problem_analysis_sheet ||
    root.problemAnalysisSheet ||
    nestedRca?.problem_analysis_sheet ||
    nestedRca?.problemAnalysisSheet ||
    null;

  const candidates = [];
  const pushUrl = (val) => {
    const normalized = normalizeImageUrl(val);
    if (normalized && !candidates.includes(normalized)) {
      candidates.push(normalized);
    }
  };

  const singleKeys = [
    'problem_image_url',
    'problemImageUrl',
    'cloudinary_url',
    'cloudinaryUrl',
    'secure_url',
    'secureUrl',
    'image_url',
    'imageUrl',
    'problem_image',
    'problemImage',
    'photoLeftUrl',
    'photo_left_url',
    'photoRightUrl',
    'photo_right_url',
    'defectImageUrl',
    'beforeImageUrl',
    'afterImageUrl',
  ];

  const arrayKeys = [
    'images',
    'attachments',
    'problem_images',
    'problemImages',
    'photos',
  ];

  [root, nestedRca, sheet].forEach((obj) => {
    if (!obj || typeof obj !== 'object') return;
    singleKeys.forEach((key) => {
      if (obj[key]) pushUrl(obj[key]);
    });
    arrayKeys.forEach((key) => {
      if (Array.isArray(obj[key])) {
        obj[key].forEach(pushUrl);
      }
    });
  });

  return candidates;
};

const cleanSignOffName = (val) => {
  const text = String(val || '').trim();
  return text === '-' || text === '—' ? '' : text;
};

const resolveAdminSignOffName = (raw) =>
  cleanSignOffName(
    raw?.approved_by_name ||
      raw?.approved_by_user?.full_name ||
      raw?.approved_by ||
      raw?.verified_by_name ||
      raw?.verified_by_user?.full_name ||
      raw?.verified_by ||
      raw?.reviewed_by_name ||
      raw?.reviewed_by_user?.full_name ||
      raw?.reviewed_by ||
      raw?.closed_by_user?.full_name ||
      raw?.closed_by ||
      raw?.admin_name ||
      raw?.action_by_name ||
      ''
  );

const normalizeSheetFromBackend = (raw, extractedImages = []) => {
  const base = createDefaultProblemAnalysisSheet();
  const src = raw?.problem_analysis_sheet || raw?.problemAnalysisSheet || null;
  const primaryImage = extractedImages[0] || null;
  const secondaryImage = extractedImages[1] || null;
  const rawStatus = String(raw?.status || '').toUpperCase();
  const isAdminActioned = rawStatus === 'CLOSED' || rawStatus === 'REJECTED';
  const adminFallback = isAdminActioned ? resolveAdminSignOffName(raw) : '';
  const resolvedVerifiedByHod =
    cleanSignOffName(
      raw?.verified_by_name ||
        raw?.verified_by_user?.full_name ||
        raw?.verified_by ||
        src?.verifiedByHod
    ) || adminFallback;
  const resolvedApprovedByQaHod =
    cleanSignOffName(
      raw?.approved_by_name ||
        raw?.approved_by_user?.full_name ||
        raw?.approved_by ||
        src?.approvedByQaHod
    ) || adminFallback;

  if (!src || typeof src !== 'object') {
    return {
      ...base,
      problemDescription: raw?.problem_description || '',
      dateOfOccurrence: raw?.date_of_occurrence || '',
      teamMembers: raw?.team_members || '',
      photoLeftUrl: primaryImage,
      photoRightUrl: secondaryImage,
      horizontalDeployment: raw?.horizontal_deployment || '',
      preparedBy: raw?.prepared_by_name || raw?.prepared_by_user?.full_name || '',
      verifiedByHod: resolvedVerifiedByHod,
      approvedByQaHod: resolvedApprovedByQaHod,
    };
  }

  const rawDocs = Array.isArray(src.verificationCheckpoints)
    ? src.verificationCheckpoints
    : [];
  let mergedDocs;
  if (rawDocs.length > 0) {
    const trimmedDocs = rawDocs.slice(0, 6).map((r) => ({ ...r }));
    mergedDocs = padRows(trimmedDocs, 6, (idx) => ({
      processDocument: DEFAULT_DOC_ROWS[idx]?.processDocument || '',
      description: '',
      targetDate: '',
      status: '',
    }));
    if (!String(mergedDocs[5]?.processDocument || '').trim()) {
      mergedDocs[5] = { ...mergedDocs[5], processDocument: 'Others' };
    }
  } else {
    mergedDocs = DEFAULT_DOC_ROWS.map((r) => ({ ...r }));
  }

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
    photoLeftUrl: primaryImage || normalizeImageUrl(src.photoLeftUrl) || null,
    photoRightUrl: secondaryImage || normalizeImageUrl(src.photoRightUrl) || null,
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
    capaActions: padRows(
      Array.isArray(src.capaActions) ? src.capaActions.slice(0, 6) : [],
      6,
      () => ({
        sno: '',
        action: '',
        responsibility: '',
        date: '',
      })
    ),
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
    preparedBy:
      cleanSignOffName(src.preparedBy) ||
      cleanSignOffName(raw?.prepared_by_name || raw?.prepared_by_user?.full_name) ||
      '',
    verifiedByHod: resolvedVerifiedByHod,
    approvedByQaHod: resolvedApprovedByQaHod,
  };
};

export const normalizeRcaReport = (rawInput) => {
  if (!rawInput || typeof rawInput !== 'object') return null;
  const raw =
    rawInput.data &&
      typeof rawInput.data === 'object' &&
      !rawInput.rca_id &&
      !rawInput.rca_code
      ? rawInput.data
      : rawInput;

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
  const extractedImages = extractRcaImageUrls(raw);
  const sheet = normalizeSheetFromBackend(raw, extractedImages);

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
    problemImageUrl: extractedImages[0] || sheet.photoLeftUrl || null,
    problemImages: extractedImages,
    verifiedByName:
      cleanSignOffName(
        raw.verified_by_name ||
          raw.verified_by_user?.full_name ||
          raw.verified_by
      ) ||
      sheet.verifiedByHod ||
      (rawStatus === 'CLOSED' || rawStatus === 'REJECTED'
        ? resolveAdminSignOffName(raw)
        : ''),
    verifiedAt: raw.verified_at || '',
    approvedByName:
      cleanSignOffName(
        raw.approved_by_name ||
          raw.approved_by_user?.full_name ||
          raw.approved_by
      ) ||
      sheet.approvedByQaHod ||
      (rawStatus === 'CLOSED' || rawStatus === 'REJECTED'
        ? resolveAdminSignOffName(raw)
        : ''),
    approvedAt: raw.approved_at || '',
    closedBy:
      cleanSignOffName(
        raw.closed_by_user?.full_name ||
          raw.closed_by ||
          raw.approved_by_name ||
          raw.approved_by
      ) || '',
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
    const res = await apiClient.get(`/api/rca${qs}`);
    const payload = res?.data && typeof res.data === 'object' ? res.data : res;
    const rawList = Array.isArray(payload?.rca_list)
      ? payload.rca_list
      : Array.isArray(payload?.items)
        ? payload.items
        : Array.isArray(payload)
          ? payload
          : [];
    const list = rawList.map(normalizeRcaReport).filter(Boolean);
    return {
      rcaList: list,
      total: payload?.total ?? list.length,
      page: payload?.page ?? 1,
      page_size: payload?.page_size ?? 200,
      total_pages: payload?.total_pages ?? 1,
    };
  },

  // GET /api/rca/{rca_identifier}
  async fetchRcaById(rcaIdentifier) {
    const res = await apiClient.get(
      `/api/rca/${encodeURIComponent(String(rcaIdentifier))}`
    );
    const payload = res?.data && typeof res.data === 'object' ? res.data : res;
    return normalizeRcaReport(payload?.rca ?? payload);
  },

  // GET /api/rca/by-breakdown/{breakdown_identifier}
  async fetchRcaByBreakdown(breakdownIdentifier) {
    try {
      const res = await apiClient.get(
        `/api/rca/by-breakdown/${encodeURIComponent(String(breakdownIdentifier))}`
      );
      const payload = res?.data && typeof res.data === 'object' ? res.data : res;
      return normalizeRcaReport(payload?.rca ?? payload);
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
    const payload = data?.data && typeof data.data === 'object' ? data.data : data;
    const normalizedRca = normalizeRcaReport(payload?.rca ?? null);
    const extracted = extractRcaImageUrls(payload);
    const uploadedUrl =
      extracted[0] || normalizedRca?.problemImageUrl || null;
    return {
      message: payload?.message || data?.message || 'Problem image uploaded successfully.',
      problemImageUrl: uploadedUrl,
      rca: normalizedRca
        ? {
          ...normalizedRca,
          problemImageUrl: uploadedUrl || normalizedRca.problemImageUrl,
          problemImages:
            uploadedUrl && !normalizedRca.problemImages?.includes(uploadedUrl)
              ? [uploadedUrl, ...(normalizedRca.problemImages || [])]
              : normalizedRca.problemImages || (uploadedUrl ? [uploadedUrl] : []),
          problemAnalysisSheet: {
            ...normalizedRca.problemAnalysisSheet,
            photoLeftUrl:
              uploadedUrl ||
              normalizedRca.problemAnalysisSheet?.photoLeftUrl ||
              null,
          },
        }
        : null,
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

  // PATCH /api/rca/{rca_identifier}/reject (with PUT fallback on 405)
  async rejectRca(rcaIdentifier, payload = {}) {
    const endpoint = `/api/rca/${encodeURIComponent(String(rcaIdentifier))}/reject`;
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
      message: data?.message || 'RCA rejected.',
      rca: normalizeRcaReport(data?.rca ?? data),
    };
  },

  // DELETE /api/rca/{rca_identifier}
  async deleteRca(rcaIdentifier) {
    const data = await apiClient.delete(
      `/api/rca/${encodeURIComponent(String(rcaIdentifier))}`
    );
    return {
      message: data?.message || 'RCA report deleted successfully.',
      deletedRcaId: data?.deleted_rca_id ?? data?.deletedRcaId ?? null,
      deletedRcaCode:
        data?.deleted_rca_code ?? data?.deletedRcaCode ?? String(rcaIdentifier),
    };
  },
};

export default rcaService;
