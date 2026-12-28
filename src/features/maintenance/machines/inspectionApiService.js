import apiClient from '../../../services/api';
import { createInitialRevisions } from './checksheetService';
import {
  aggregateSparePartsByDay,
  extractTextAndPmSpareParts,
  normalizePmSparePartsList,
  normalizeSparePartsByDayMap,
} from './pmSparePartsUtils';

const INSPECTION_STATUS_TO_UI = {
  OPEN: 'Scheduled',
  DRAFT: 'Draft',
  IN_PROGRESS: 'In Progress',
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

const OBS_ROWS_MARKER = '\n__OBS_ROWS__:';
const VERIFIED_BY_MARKER = '\n__VERIFIED_BY__:';
const ADMIN_META_MARKER = '\n__ADMIN_META__:';

export const getInitials = (name) => {
  const cleaned = String(name || '').trim();
  if (!cleaned) return '';
  return cleaned
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase())
    .join('');
};

const parseJsonIfString = (val) => {
  if (typeof val !== 'string') return val;
  const trimmed = val.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
};

export const extractEngineerRemarksAndEmbeddedObs = (rawRemarks) => {
  let working = String(rawRemarks || '');
  let embeddedVerifiedBy = {};
  let embeddedRows = [];

  const verIdx = working.indexOf('__VERIFIED_BY__:');
  if (verIdx !== -1) {
    const verJsonPart = working.slice(verIdx + '__VERIFIED_BY__:'.length).trim();
    const parsedVer = parseJsonIfString(verJsonPart);
    if (parsedVer && typeof parsedVer === 'object' && !Array.isArray(parsedVer)) {
      embeddedVerifiedBy = parsedVer;
    }
    working = working.slice(0, verIdx).trim();
  }

  const obsIdx = working.indexOf('__OBS_ROWS__:');
  if (obsIdx !== -1) {
    const obsJsonPart = working.slice(obsIdx + '__OBS_ROWS__:'.length).trim();
    const parsedObs = parseJsonIfString(obsJsonPart);
    if (Array.isArray(parsedObs)) {
      embeddedRows = parsedObs;
    }
    working = working.slice(0, obsIdx).trim();
  }

  return {
    cleanRemarks: working.trim(),
    embeddedRows,
    embeddedVerifiedBy,
  };
};

export const serializeFlatObservationsToRows = (obsMap = {}) => {
  if (!obsMap || typeof obsMap !== 'object') return [];
  const rows = [];
  for (let rowNum = 1; rowNum <= 20; rowNum += 1) {
    const nested = obsMap[rowNum] || obsMap[String(rowNum)];
    const dateVal = String(
      obsMap[`${rowNum}-date`] ??
      nested?.obs_date ??
      nested?.date ??
      nested?.entry_date ??
      ''
    ).trim();
    const cpNoVal = String(
      obsMap[`${rowNum}-cpNo`] ??
      nested?.cp_no ??
      nested?.cpNo ??
      ''
    ).trim();
    const obsVal = String(
      obsMap[`${rowNum}-obs`] ??
      nested?.observation_and_action ??
      nested?.observation_and_actions ??
      nested?.observation ??
      nested?.action ??
      ''
    ).trim();

    if (!dateVal && !cpNoVal && !obsVal) continue;
    rows.push({
      row: rowNum,
      obs_date: dateVal || null,
      cp_no: cpNoVal || null,
      observation_and_action: obsVal || '',
    });
  }
  return rows;
};

export const encodeEngineerRemarksWithObservations = (
  engineerRemarks,
  obsMap,
  verifiedByMap = null
) => {
  let result = String(engineerRemarks || '').trim();
  const rows = serializeFlatObservationsToRows(obsMap);
  if (rows.length > 0) {
    result = `${result}${OBS_ROWS_MARKER}${JSON.stringify(rows)}`;
  }
  const cleanVerified = {};
  if (verifiedByMap && typeof verifiedByMap === 'object') {
    Object.entries(verifiedByMap).forEach(([dayKey, val]) => {
      const cleaned = String(val || '').trim().toUpperCase();
      if (cleaned) cleanVerified[String(dayKey)] = cleaned;
    });
  }
  if (Object.keys(cleanVerified).length > 0) {
    result = `${result}${VERIFIED_BY_MARKER}${JSON.stringify(cleanVerified)}`;
  }
  return result || null;
};

export const serializeRevisionHistoryRows = (revisions = []) => {
  if (!Array.isArray(revisions)) return [];
  const rows = [];
  revisions.slice(0, 5).forEach((rev, idx) => {
    if (!rev || typeof rev !== 'object') return;
    const sNo = String(rev.sNo ?? rev.s_no ?? '').trim();
    const description = String(rev.description ?? '').trim();
    const revisionNo = String(rev.revisionNo ?? rev.revision_no ?? '').trim();
    const revisionDate = String(
      rev.revisionDate ?? rev.revision_date ?? ''
    ).trim();
    if (!sNo && !description && !revisionNo && !revisionDate) return;
    rows.push({
      rowIndex: idx,
      s_no: sNo,
      description,
      revision_no: revisionNo,
      revision_date: revisionDate,
    });
  });
  return rows;
};

export const encodeAdminRemarksWithTables = (
  adminRemarks,
  obsMap,
  revisions
) => {
  const clean = String(adminRemarks || '').trim();
  const obsRows = serializeFlatObservationsToRows(obsMap);
  const revRows = serializeRevisionHistoryRows(revisions);
  if (obsRows.length === 0 && revRows.length === 0) {
    return clean || null;
  }
  const meta = {};
  if (obsRows.length > 0) meta.observations = obsRows;
  if (revRows.length > 0) meta.revisions = revRows;
  return `${clean}${ADMIN_META_MARKER}${JSON.stringify(meta)}`;
};

export const extractAdminRemarksAndEmbeddedTables = (rawRemarks) => {
  const text = String(rawRemarks || '');
  const markerIdx = text.indexOf('__ADMIN_META__:');
  if (markerIdx === -1) {
    return { cleanRemarks: text, embeddedObsRows: [], embeddedRevRows: [] };
  }
  const cleanRemarks = text.slice(0, markerIdx).trim();
  const jsonPart = text.slice(markerIdx + '__ADMIN_META__:'.length).trim();
  const parsed = parseJsonIfString(jsonPart);
  return {
    cleanRemarks,
    embeddedObsRows: Array.isArray(parsed?.observations)
      ? parsed.observations
      : [],
    embeddedRevRows: Array.isArray(parsed?.revisions) ? parsed.revisions : [],
  };
};

const hydrateRevisionHistory = (...sources) => {
  const base = createInitialRevisions();
  sources.forEach((source) => {
    const parsed = parseJsonIfString(source);
    if (!Array.isArray(parsed)) return;
    parsed.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const targetIdx = Number.isFinite(Number(item.rowIndex))
        ? Number(item.rowIndex)
        : idx;
      if (targetIdx < 0 || targetIdx >= base.length) return;
      const sNo = String(item.s_no ?? item.sNo ?? '').trim();
      const description = String(item.description ?? '').trim();
      const revisionNo = String(
        item.revision_no ?? item.revisionNo ?? ''
      ).trim();
      const revisionDate = String(
        item.revision_date ?? item.revisionDate ?? ''
      ).trim();
      if (sNo || description || revisionNo || revisionDate) {
        base[targetIdx] = {
          sNo: sNo || base[targetIdx].sNo,
          description: description || base[targetIdx].description,
          revisionNo: revisionNo || base[targetIdx].revisionNo,
          revisionDate: revisionDate || base[targetIdx].revisionDate,
        };
      }
    });
  });
  return base;
};

const hydrateObservationsSourceIntoFlatMap = (source, targetMap) => {
  const parsed = parseJsonIfString(source);
  if (!parsed || typeof parsed !== 'object') return;

  if (Array.isArray(parsed)) {
    parsed.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const rowNum = Number(item.row ?? item.row_no ?? item.s_no ?? idx + 1);
      if (!Number.isFinite(rowNum) || rowNum < 1 || rowNum > 20) return;
      const dateVal = String(
        item.obs_date ?? item.date ?? item.entry_date ?? ''
      ).trim();
      const cpNoVal = String(item.cp_no ?? item.cpNo ?? '').trim();
      const obsVal = String(
        item.observation_and_action ??
        item.observation_and_actions ??
        item.observation ??
        item.action ??
        ''
      ).trim();
      if (dateVal) targetMap[`${rowNum}-date`] = dateVal;
      if (cpNoVal) targetMap[`${rowNum}-cpNo`] = cpNoVal;
      if (obsVal) targetMap[`${rowNum}-obs`] = obsVal;
    });
    return;
  }

  Object.entries(parsed).forEach(([key, val]) => {
    // Flat keys: "1-date", "1-cpNo", "1-obs"
    const flatMatch = String(key).match(/^(\d+)-(date|cpNo|obs)$/);
    if (flatMatch) {
      const textVal = String(val ?? '').trim();
      if (textVal) targetMap[key] = textVal;
      return;
    }
    // Numbered object entries: { "1": { date, cpNo, observation } }
    const rowNum = Number(key);
    if (
      Number.isFinite(rowNum) &&
      rowNum >= 1 &&
      rowNum <= 20 &&
      val &&
      typeof val === 'object'
    ) {
      const dateVal = String(
        val.obs_date ?? val.date ?? val.entry_date ?? ''
      ).trim();
      const cpNoVal = String(val.cp_no ?? val.cpNo ?? '').trim();
      const obsVal = String(
        val.observation_and_action ??
        val.observation_and_actions ??
        val.observation ??
        val.action ??
        ''
      ).trim();
      if (dateVal) targetMap[`${rowNum}-date`] = dateVal;
      if (cpNoVal) targetMap[`${rowNum}-cpNo`] = cpNoVal;
      if (obsVal) targetMap[`${rowNum}-obs`] = obsVal;
    }
  });
};

// Normalize DailyPMOut (and legacy InspectionOut) into both Schedule row & Checksheet record shapes
export const normalizeInspectionRecord = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  const numericId = raw.daily_pm_id ?? raw.inspection_id ?? null;
  const code =
    raw.pm_code ||
    raw.inspection_code ||
    (numericId != null ? String(numericId) : '');
  const rawStatus = String(raw.status || 'OPEN').toUpperCase();
  const uiStatus = INSPECTION_STATUS_TO_UI[rawStatus] || 'Draft';

  const marks = {};
  const performedBy = {};
  const verifiedBy = {};
  const dayStatuses = {};
  let dataValues = {};

  let rawEntriesData = raw.entries_data;
  if (typeof rawEntriesData === 'string') {
    try {
      rawEntriesData = JSON.parse(rawEntriesData);
    } catch {
      rawEntriesData = null;
    }
  }

  if (rawEntriesData && typeof rawEntriesData === 'object' && !Array.isArray(rawEntriesData)) {
    if (rawEntriesData.marks && typeof rawEntriesData.marks === 'object') {
      Object.assign(marks, rawEntriesData.marks);
    }
    if (rawEntriesData.performedBy && typeof rawEntriesData.performedBy === 'object') {
      Object.assign(performedBy, rawEntriesData.performedBy);
    }
    if (
      rawEntriesData.performed_by_initials &&
      typeof rawEntriesData.performed_by_initials === 'object'
    ) {
      Object.assign(performedBy, rawEntriesData.performed_by_initials);
    }
    if (rawEntriesData.verifiedBy && typeof rawEntriesData.verifiedBy === 'object') {
      Object.assign(verifiedBy, rawEntriesData.verifiedBy);
    }
    if (
      rawEntriesData.verified_by_initials &&
      typeof rawEntriesData.verified_by_initials === 'object'
    ) {
      Object.assign(verifiedBy, rawEntriesData.verified_by_initials);
    }
    if (rawEntriesData.dataValues && typeof rawEntriesData.dataValues === 'object') {
      dataValues = { ...rawEntriesData.dataValues };
    }
    const rawDayStatuses =
      rawEntriesData.dayStatuses || rawEntriesData.day_statuses || raw.day_statuses;
    if (rawDayStatuses && typeof rawDayStatuses === 'object' && !Array.isArray(rawDayStatuses)) {
      Object.entries(rawDayStatuses).forEach(([dayKey, stVal]) => {
        const cleanDay = String(dayKey).trim();
        const cleanSt = String(stVal || '').trim().toUpperCase();
        if (cleanDay && cleanSt) {
          dayStatuses[cleanDay] = cleanSt;
        }
      });
    }
  }
  const sparePartsByDay = normalizeSparePartsByDayMap(
    rawEntriesData?.sparePartsByDay || rawEntriesData?.spare_parts_by_day
  );
  if (
    raw.performed_by_initials &&
    typeof raw.performed_by_initials === 'object'
  ) {
    Object.assign(performedBy, raw.performed_by_initials);
  }
  if (
    raw.verified_by_initials &&
    typeof raw.verified_by_initials === 'object'
  ) {
    Object.assign(verifiedBy, raw.verified_by_initials);
  }

  const entries = Array.isArray(raw.daily_entries)
    ? raw.daily_entries
    : Array.isArray(rawEntriesData)
      ? rawEntriesData
      : Array.isArray(rawEntriesData?.daily_entries)
        ? rawEntriesData.daily_entries
        : [];
  entries.forEach((entry) => {
    const sNo = entry.s_no ?? entry.checkpoint_id;
    const day = entry.day_of_month;
    if (sNo != null && day != null) {
      const mark = ENTRY_STATUS_TO_MARK[String(entry.status || '').toUpperCase()] ?? '';
      if (mark && !marks[`${sNo}-${day}`]) {
        marks[`${sNo}-${day}`] = mark;
      }
      if (entry.performed_by_initial && !performedBy[day]) {
        performedBy[day] = entry.performed_by_initial;
      }
      if (entry.verified_by_initial && !verifiedBy[day]) {
        verifiedBy[day] = entry.verified_by_initial;
      }
    }
  });

  if (raw.data_values && typeof raw.data_values === 'object') {
    dataValues = { ...dataValues, ...raw.data_values };
  }
  if (raw.dataValues && typeof raw.dataValues === 'object') {
    dataValues = { ...dataValues, ...raw.dataValues };
  }

  const observations = {};
  const {
    cleanRemarks: cleanEngineerRemarks,
    embeddedRows,
    embeddedVerifiedBy,
  } = extractEngineerRemarksAndEmbeddedObs(raw.engineer_remarks);
  if (embeddedVerifiedBy && typeof embeddedVerifiedBy === 'object') {
    Object.assign(verifiedBy, embeddedVerifiedBy);
  }
  const {
    cleanRemarks: cleanAdminRemarks,
    embeddedObsRows: adminEmbeddedObsRows,
    embeddedRevRows: adminEmbeddedRevRows,
  } = extractAdminRemarksAndEmbeddedTables(raw.admin_remarks);

  hydrateObservationsSourceIntoFlatMap(raw.observations_data, observations);
  hydrateObservationsSourceIntoFlatMap(raw.observations, observations);
  hydrateObservationsSourceIntoFlatMap(raw.observation_rows, observations);
  hydrateObservationsSourceIntoFlatMap(raw.observation_actions, observations);
  hydrateObservationsSourceIntoFlatMap(raw.remarks_table, observations);
  hydrateObservationsSourceIntoFlatMap(embeddedRows, observations);
  hydrateObservationsSourceIntoFlatMap(adminEmbeddedObsRows, observations);

  const revisions = hydrateRevisionHistory(
    raw.revision_history,
    raw.revisions,
    raw.revision_rows,
    adminEmbeddedRevRows
  );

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
  const extractIsoYmd = (val) => {
    if (!val) return '';
    const match = String(val)
      .trim()
      .match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : '';
  };
  const createdAtYmd = extractIsoYmd(raw.created_at);
  const createdAtMatchesMonth =
    Boolean(createdAtYmd) && (!monthYear || createdAtYmd.startsWith(monthYear));

  const startDate =
    extractIsoYmd(raw.start_date) ||
    extractIsoYmd(raw.startDate) ||
    extractIsoYmd(raw.scheduled_date) ||
    extractIsoYmd(raw.scheduledDate) ||
    extractIsoYmd(raw.date_of_insp) ||
    extractIsoYmd(rawEntriesData?.startDate) ||
    extractIsoYmd(rawEntriesData?.start_date) ||
    (createdAtMatchesMonth ? createdAtYmd : '') ||
    (monthYear ? `${monthYear}-01` : '');
  const endDate =
    extractIsoYmd(raw.end_date) ||
    extractIsoYmd(raw.stop_date) ||
    extractIsoYmd(rawEntriesData?.endDate) ||
    '';

  return {
    ...raw,
    daily_pm_id: numericId,
    pm_code: code,
    inspection_id: numericId,
    createdAt: raw.created_at
      ? new Date(raw.created_at).getTime() || Number(numericId) || 0
      : Number(numericId) || 0,
    inspection_code: code,
    // Schedule shape fields
    scheduleId: code,
    // Checksheet record shape fields
    recordId: code,
    taskId: code,
    machineId: raw.machine_id != null ? String(raw.machine_id) : '',
    machineName: raw.machine_name || '',
    subMachineId: raw.sub_machine_id ?? null,
    subMachineName: raw.sub_machine_name || '',
    subCategory: raw.sub_category || '',
    equipmentType: raw.main_machine || 'Injection Moulding Machine',
    line: raw.main_machine || '',
    monthYear,
    inspectionDate: startDate,
    scheduledDueDate: startDate,
    startDate,
    stopDate: endDate,
    endDate,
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
    dataValues,
    performedBy,
    verifiedBy,
    dayStatuses,
    sparePartsByDay,
    observations,
    revisions,
    sparePartsUsed: (() => {
      const fromApi = normalizePmSparePartsList(
        raw.spare_parts_used || raw.sparePartsUsed || []
      );
      if (fromApi.length > 0) return fromApi;
      const fromEntries = normalizePmSparePartsList(
        rawEntriesData?.sparePartsUsed || rawEntriesData?.spare_parts_used || []
      );
      if (fromEntries.length > 0) return fromEntries;
      return extractTextAndPmSpareParts(raw.technician_remarks || '').sparePartsUsed;
    })(),
    preparedBy: raw.prepared_by || '',
    approvedBy: raw.approved_by || raw.approved_by_user?.full_name || '',
    submittedBy:
      raw.submitted_by_user?.full_name || raw.prepared_by || techName,
    submittedByCode: raw.submitted_by_user?.employee_code || techCode,
    submittedAt: formatDateTimeShort(raw.submitted_at),
    technicianRemarks: extractTextAndPmSpareParts(raw.technician_remarks || '').cleanText,
    reviewedBy: raw.reviewed_by_user?.full_name || '',
    reviewedAt: formatDateTimeShort(raw.reviewed_at),
    engineerRemarks: cleanEngineerRemarks,
    adminRemarks: cleanAdminRemarks,
    rejectionReason: raw.rejection_reason || '',
    closedBy:
      raw.closed_by_user?.full_name || raw.approved_by_user?.full_name || '',
    closedAt: formatDateTimeShort(raw.closed_at || raw.approved_at),
  };
};

// Resolve backend auxiliary_type ONLY for the 3 supported D/W/M auxiliaries
export const resolveAuxiliaryApiType = (...candidates) => {
  const combined = candidates
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase())
    .join(' ');
  if (!combined) return null;
  if (
    /\bmtc\b/.test(combined) ||
    combined.includes('mould temperature controller') ||
    combined.includes('mold temperature controller')
  ) {
    return 'MTC';
  }
  if (
    combined.includes('hopper dryer') ||
    combined.includes('hopper-dryer') ||
    combined.includes('hopperdryer') ||
    combined.includes('hopper_dryer') ||
    combined.includes('hopper air dryer') ||
    combined.includes('hot air dryer') ||
    (combined.includes('hopper') && combined.includes('dryer'))
  ) {
    return 'HOPPER_DRYER';
  }
  if (
    combined.includes('twin loader') ||
    combined.includes('twin-loader') ||
    combined.includes('twinloader') ||
    combined.includes('twin_loader') ||
    combined.includes('vacuum loader') ||
    combined.includes('vacuum-loader') ||
    combined.includes('vacuumloader') ||
    combined.includes('vacuum_loader')
  ) {
    return 'VACUUM_LOADER';
  }
  return null;
};

// Normalize AuxiliaryPMOut (/api/pm/auxiliary) into the unified Schedule & Checksheet record shape
export const normalizeAuxiliaryPmRecord = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  const numericId = raw.aux_pm_id ?? null;
  const code =
    raw.aux_pm_code ||
    raw.pm_code ||
    (numericId != null ? String(numericId) : '');
  const rawStatus = String(raw.status || 'OPEN').toUpperCase();
  const uiStatus = INSPECTION_STATUS_TO_UI[rawStatus] || 'Draft';

  const marks = {};
  const dataValues = {};
  const performedBy = {};
  const verifiedBy = {};
  const dayStatuses = {};

  const checkpoints = Array.isArray(raw.checkpoints) ? raw.checkpoints : [];
  checkpoints.forEach((cp) => {
    const sNo = cp?.s_no ?? cp?.sNo;
    if (sNo == null) return;
    let daysObj = parseJsonIfString(cp?.days_data ?? cp?.daysData);
    if (!daysObj || typeof daysObj !== 'object' || Array.isArray(daysObj)) {
      return;
    }
    Object.entries(daysObj).forEach(([dayKey, val]) => {
      const cleanDay = String(dayKey).trim();
      if (!/^\d+$/.test(cleanDay)) return;
      const upper = String(val ?? '').trim().toUpperCase();
      if (!upper || upper === 'NOT_CHECKED') return;
      const mapped =
        ENTRY_STATUS_TO_MARK[upper] ??
        (upper === 'NG' || upper === 'X' || upper === '✗' || upper === '✕'
          ? 'NG'
          : upper === 'OK' || upper === '✓'
            ? 'OK'
            : upper === 'NA' || upper === 'N/A' || upper === '—'
              ? 'NA'
              : '');
      if (mapped) {
        marks[`${sNo}-${cleanDay}`] = mapped;
      } else {
        dataValues[`${sNo}-${cleanDay}`] = String(val).trim();
      }
    });
  });

  let metaStartDate = '';
  let metaEndDate = '';
  const rawPerf = parseJsonIfString(raw.performed_by_initials);
  if (rawPerf && typeof rawPerf === 'object' && !Array.isArray(rawPerf)) {
    Object.entries(rawPerf).forEach(([k, v]) => {
      if (k === '_dayStatuses' && v && typeof v === 'object') {
        Object.entries(v).forEach(([dk, st]) => {
          if (String(dk).trim() && String(st || '').trim()) {
            dayStatuses[String(dk).trim()] = String(st).trim().toUpperCase();
          }
        });
        return;
      }
      if (k === '_startDate' || k === '_start_date') {
        if (v) metaStartDate = String(v).trim();
        return;
      }
      if (k === '_endDate' || k === '_end_date') {
        if (v) metaEndDate = String(v).trim();
        return;
      }
      if (k.startsWith('_')) return;
      if (String(v || '').trim()) {
        performedBy[String(k).trim()] = String(v).trim();
      }
    });
  }

  const rawVer = parseJsonIfString(raw.verified_by_initials);
  if (rawVer && typeof rawVer === 'object' && !Array.isArray(rawVer)) {
    Object.entries(rawVer).forEach(([k, v]) => {
      if (String(v || '').trim()) {
        verifiedBy[String(k).trim()] = String(v).trim();
      }
    });
  }

  const rawDayStatuses = parseJsonIfString(raw.day_statuses ?? raw.dayStatuses);
  if (rawDayStatuses && typeof rawDayStatuses === 'object' && !Array.isArray(rawDayStatuses)) {
    Object.entries(rawDayStatuses).forEach(([dk, st]) => {
      if (String(dk).trim() && String(st || '').trim()) {
        dayStatuses[String(dk).trim()] = String(st).trim().toUpperCase();
      }
    });
  }

  const observations = {};
  hydrateObservationsSourceIntoFlatMap(raw.observations, observations);
  hydrateObservationsSourceIntoFlatMap(raw.observations_data, observations);

  const revisions = hydrateRevisionHistory(
    raw.revisions_data,
    raw.revisions,
    raw.revision_history
  );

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
  const extractIsoYmd = (val) => {
    if (!val) return '';
    const match = String(val)
      .trim()
      .match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : '';
  };
  const createdAtYmd = extractIsoYmd(raw.created_at);
  const createdAtMatchesMonth =
    Boolean(createdAtYmd) && (!monthYear || createdAtYmd.startsWith(monthYear));
  const startDate =
    extractIsoYmd(raw.start_date) ||
    extractIsoYmd(raw.startDate) ||
    extractIsoYmd(raw.scheduled_date) ||
    extractIsoYmd(raw.scheduledDate) ||
    extractIsoYmd(metaStartDate) ||
    (createdAtMatchesMonth ? createdAtYmd : '') ||
    (monthYear ? `${monthYear}-01` : '');
  const endDate =
    extractIsoYmd(raw.end_date) ||
    extractIsoYmd(raw.stop_date) ||
    extractIsoYmd(metaEndDate) ||
    '';

  return {
    ...raw,
    isAuxiliaryPm: true,
    aux_pm_id: numericId,
    aux_pm_code: code,
    auxiliaryType: raw.auxiliary_type || '',
    equipmentName: raw.equipment_name || '',
    pm_code: code,
    inspection_id: numericId,
    createdAt: raw.created_at
      ? new Date(raw.created_at).getTime() || Number(numericId) || 0
      : Number(numericId) || 0,
    inspection_code: code,
    scheduleId: code,
    recordId: code,
    taskId: code,
    machineId: raw.machine_id != null ? String(raw.machine_id) : '',
    machineName: raw.machine_name || '',
    subMachineId: raw.sub_machine_id ?? null,
    subMachineName:
      raw.sub_machine_name || raw.equipment_name || raw.auxiliary_type || '',
    subCategory: raw.sub_category || raw.equipment_name || '',
    equipmentType: raw.main_machine || 'Injection Moulding Machine',
    line: raw.main_machine || '',
    monthYear,
    inspectionDate: startDate,
    scheduledDueDate: startDate,
    startDate,
    stopDate: endDate,
    endDate,
    frequency: raw.frequency || 'Daily',
    isActive: rawStatus !== 'CLOSED',
    technicianId: raw.assigned_technician_id ?? null,
    technicianCode: techCode,
    technicianName: techName,
    assignedTechnician: techName,
    assignedTechnicianCode: techCode,
    assignedTechnicianId: raw.assigned_technician_id ?? null,
    engineerId: raw.assigned_engineer_id ?? null,
    engineerName: engName,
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
    dataValues,
    performedBy,
    verifiedBy,
    dayStatuses,
    observations,
    revisions,
    checkpoints,
    sparePartsUsed: (() => {
      const fromApi = normalizePmSparePartsList(
        raw.spare_parts_used || raw.sparePartsUsed || []
      );
      if (fromApi.length > 0) return fromApi;
      return extractTextAndPmSpareParts(raw.technician_remarks || '').sparePartsUsed;
    })(),
    preparedBy: raw.prepared_by || '',
    approvedBy: raw.approved_by || raw.approved_by_user?.full_name || '',
    submittedBy:
      raw.submitted_by_user?.full_name || raw.prepared_by || techName,
    submittedByCode: raw.submitted_by_user?.employee_code || techCode,
    submittedAt: formatDateTimeShort(raw.submitted_at),
    technicianRemarks: extractTextAndPmSpareParts(raw.technician_remarks || '').cleanText,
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

// Convert DailyChecksheet working sheet into AuxiliaryPMFillSubmitRequest payload
export const buildAuxiliaryPmFillPayload = (sheet = {}, actorName = '') => {
  const marks = sheet?.marks || {};
  const dataValues = sheet?.dataValues || {};
  const performedBy = sheet?.performedBy || {};
  const verifiedBy = sheet?.verifiedBy || {};

  // Group marks & dataValues by s_no into checkpoints[].days_data
  const daysBySNo = {};
  Object.entries(marks).forEach(([key, markVal]) => {
    const [sNoStr, dayStr] = key.split('-');
    const sNo = Number(sNoStr);
    const day = Number(dayStr);
    if (!Number.isFinite(sNo) || !Number.isFinite(day) || day < 1 || day > 31) {
      return;
    }
    const apiVal =
      MARK_TO_ENTRY_STATUS[String(markVal || '').toUpperCase()] || 'NOT_CHECKED';
    if (!daysBySNo[sNo]) daysBySNo[sNo] = {};
    daysBySNo[sNo][String(day)] = apiVal;
  });

  Object.entries(dataValues).forEach(([key, rawVal]) => {
    const [sNoStr, dayStr] = key.split('-');
    const sNo = Number(sNoStr);
    const day = Number(dayStr);
    const textVal = String(rawVal ?? '').trim();
    if (
      !Number.isFinite(sNo) ||
      !Number.isFinite(day) ||
      day < 1 ||
      day > 31
    ) {
      return;
    }
    if (!daysBySNo[sNo]) daysBySNo[sNo] = {};
    daysBySNo[sNo][String(day)] = textVal || 'NOT_CHECKED';
  });

  const checkpoints = Object.entries(daysBySNo).map(([sNoStr, daysData]) => ({
    s_no: Number(sNoStr),
    days_data: daysData,
  }));

  const observations = serializeFlatObservationsToRows(
    sheet?.observations || {}
  ).map((row) => ({
    row_no: row.row,
    obs_date: row.obs_date || null,
    cp_no: row.cp_no || null,
    observation_and_actions: row.observation_and_action || '',
  }));

  const revisions = serializeRevisionHistoryRows(sheet?.revisions || []);
  const preservedStartDate = String(
    sheet?.startDate ||
    sheet?.start_date ||
    sheet?.scheduledDueDate ||
    sheet?.inspectionDate ||
    ''
  )
    .trim()
    .slice(0, 10);
  const preservedEndDate = String(
    sheet?.endDate || sheet?.stopDate || sheet?.end_date || ''
  )
    .trim()
    .slice(0, 10);
  const performedByWithMeta = { ...performedBy };
  if (/^\d{4}-\d{2}-\d{2}$/.test(preservedStartDate)) {
    performedByWithMeta._startDate = preservedStartDate;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(preservedEndDate)) {
    performedByWithMeta._endDate = preservedEndDate;
  }
  if (
    sheet?.dayStatuses &&
    typeof sheet.dayStatuses === 'object' &&
    Object.keys(sheet.dayStatuses).length > 0
  ) {
    performedByWithMeta._dayStatuses = sheet.dayStatuses;
  }

  const apiAuxSparePartsUsed = normalizePmSparePartsList(
    sheet?.sparePartsUsed || []
  )
    .filter((sp) => sp.partId != null && !Number.isNaN(Number(sp.partId)))
    .map((sp) => ({
      PartId: Number(sp.partId),
      quantity_used: Number(sp.quantityUsed),
    }));

  return {
    checkpoints,
    observations,
    performed_by_initials: performedByWithMeta,
    verified_by_initials: verifiedBy,
    revisions_data: revisions,
    prepared_by: sheet?.preparedBy || actorName || null,
    technician_remarks: sheet?.technicianRemarks || null,
    ...(Array.isArray(sheet?.sparePartsUsed)
      ? { spare_parts_used: apiAuxSparePartsUsed }
      : {}),
  };
};

// Convert DailyChecksheet working sheet into DailyPMFillSubmitRequest payload
export const buildInspectionFillPayload = (sheet = {}, actorName = '') => {
  const daily_entries = [];
  const marks = sheet?.marks || {};
  const dataValues = sheet?.dataValues || {};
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

  const observations = serializeFlatObservationsToRows(sheet?.observations || {});

  const preservedStartDate =
    sheet?.startDate ||
    sheet?.start_date ||
    sheet?.scheduledDueDate ||
    sheet?.inspectionDate ||
    null;
  const activeDayVal =
    sheet?.activeDay != null && Number.isFinite(Number(sheet.activeDay))
      ? Number(sheet.activeDay)
      : null;
  const existingDayStatuses =
    sheet?.dayStatuses && typeof sheet.dayStatuses === 'object'
      ? sheet.dayStatuses
      : null;

  const hasDailySparePartsByDay =
    sheet?.sparePartsByDay &&
    typeof sheet.sparePartsByDay === 'object' &&
    !Array.isArray(sheet.sparePartsByDay) &&
    Object.keys(sheet.sparePartsByDay).length > 0;
  const normalizedDailySpareByDay = hasDailySparePartsByDay
    ? normalizeSparePartsByDayMap(sheet.sparePartsByDay)
    : null;
  const normalizedSpareParts = normalizedDailySpareByDay
    ? aggregateSparePartsByDay(normalizedDailySpareByDay)
    : normalizePmSparePartsList(sheet?.sparePartsUsed || []);
  const apiDailySparePartsUsed = normalizedSpareParts
    .filter((sp) => sp.partId != null && !Number.isNaN(Number(sp.partId)))
    .map((sp) => ({
      PartId: Number(sp.partId),
      quantity_used: Number(sp.quantityUsed),
    }));

  return {
    prepared_by: sheet?.preparedBy || actorName || null,
    technician_remarks: sheet?.technicianRemarks || null,
    performed_by_initials: performedBy,
    verified_by_initials: verifiedBy,
    ...(Array.isArray(sheet?.sparePartsUsed) || normalizedDailySpareByDay
      ? { spare_parts_used: apiDailySparePartsUsed }
      : {}),
    entries_data: {
      ...(preservedStartDate ? { startDate: preservedStartDate } : {}),
      ...(activeDayVal != null ? { activeDay: activeDayVal } : {}),
      ...(existingDayStatuses && Object.keys(existingDayStatuses).length > 0
        ? { dayStatuses: existingDayStatuses }
        : {}),
      ...(normalizedDailySpareByDay
        ? { sparePartsByDay: normalizedDailySpareByDay }
        : {}),
      marks,
      dataValues,
      performedBy,
      performed_by_initials: performedBy,
      verifiedBy,
      verified_by_initials: verifiedBy,
      daily_entries,
    },
    observations_data: observations,
  };
};

export const inspectionApiService = {
  // GET /api/pm/daily/checkpoints
  async fetchCheckpoints(params = {}, requestOptions = {}) {
    const qs = buildQueryString(params);
    const data = await apiClient.get(
      `/api/pm/daily/checkpoints${qs}`,
      requestOptions
    );
    const rawList = Array.isArray(data?.checkpoints)
      ? data.checkpoints
      : Array.isArray(data)
        ? data
        : [];
    return rawList.map(normalizeInspectionCheckpoint).filter(Boolean);
  },

  // GET /api/pm/daily (backend caps page_size at le=200; auto-paginate remaining pages in parallel)
  async fetchInspections(params = {}, requestOptions = {}) {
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
    const firstData = await apiClient.get(`/api/pm/daily${qs}`, requestOptions);
    const collected = [...unwrapItems(firstData)];
    const totalPages = Math.min(Number(firstData?.total_pages ?? 1) || 1, 20);

    if (!params?.page && totalPages > 1) {
      const pagePromises = [];
      for (let nextPage = 2; nextPage <= totalPages; nextPage += 1) {
        const nextQs = buildQueryString({ ...queryBase, page: nextPage });
        pagePromises.push(
          apiClient.get(`/api/pm/daily${nextQs}`, requestOptions)
        );
      }
      const pageResults = await Promise.allSettled(pagePromises);
      pageResults.forEach((result) => {
        if (result.status === 'fulfilled') {
          const nextItems = unwrapItems(result.value);
          if (nextItems.length > 0) {
            collected.push(...nextItems);
          }
        }
      });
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

  // GET /api/pm/daily/{daily_pm_identifier}
  async fetchInspectionById(inspectionIdentifier) {
    const data = await apiClient.get(
      `/api/pm/daily/${encodeURIComponent(String(inspectionIdentifier))}`
    );
    return normalizeInspectionRecord(data?.daily_pm ?? data?.inspection ?? data);
  },

  // POST /api/pm/daily
  async createInspection(payload) {
    const data = await apiClient.post('/api/pm/daily', payload);
    return {
      message: data?.message || 'Daily PM schedule created successfully.',
      inspection: normalizeInspectionRecord(
        data?.daily_pm ?? data?.inspection ?? data
      ),
    };
  },

  // PUT /api/pm/daily/{daily_pm_identifier}
  async updateInspectionSchedule(inspectionIdentifier, payload) {
    const data = await apiClient.put(
      `/api/pm/daily/${encodeURIComponent(String(inspectionIdentifier))}`,
      payload
    );
    return {
      message: data?.message || 'Daily PM schedule updated successfully.',
      inspection: normalizeInspectionRecord(
        data?.daily_pm ?? data?.inspection ?? data
      ),
    };
  },

  // DELETE /api/pm/daily/{daily_pm_identifier}
  async deleteInspectionSchedule(inspectionIdentifier) {
    const data = await apiClient.delete(
      `/api/pm/daily/${encodeURIComponent(String(inspectionIdentifier))}`
    );
    return {
      message: data?.message || 'Daily PM schedule deleted successfully.',
      deletedInspectionId:
        data?.deleted_daily_pm_id ?? data?.deleted_inspection_id ?? null,
      deletedInspectionCode:
        data?.deleted_pm_code ??
        data?.deleted_inspection_code ??
        String(inspectionIdentifier),
    };
  },

  // PATCH /api/pm/daily/{daily_pm_identifier}/fill (PUT fallback)
  async fillInspectionChecksheet(inspectionIdentifier, payload) {
    const endpoint = `/api/pm/daily/${encodeURIComponent(String(inspectionIdentifier))}/fill`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put']);
    return {
      message: data?.message || 'Daily PM checksheet draft saved.',
      inspection: normalizeInspectionRecord(
        data?.daily_pm ?? data?.inspection ?? data
      ),
    };
  },

  // PATCH /api/pm/daily/{daily_pm_identifier}/submit (PUT / POST fallback)
  async submitInspectionChecksheet(inspectionIdentifier, payload) {
    const endpoint = `/api/pm/daily/${encodeURIComponent(String(inspectionIdentifier))}/submit`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message:
        data?.message || 'Daily PM checksheet submitted for Engineer review.',
      inspection: normalizeInspectionRecord(
        data?.daily_pm ?? data?.inspection ?? data
      ),
    };
  },

  // PATCH /api/pm/daily/{daily_pm_identifier}/review (PUT / POST fallback)
  async reviewInspectionChecksheet(inspectionIdentifier, payload = {}) {
    const endpoint = `/api/pm/daily/${encodeURIComponent(String(inspectionIdentifier))}/review`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message:
        data?.message ||
        'Daily PM checksheet reviewed and forwarded to Admin.',
      inspection: normalizeInspectionRecord(
        data?.daily_pm ?? data?.inspection ?? data
      ),
    };
  },

  // PATCH /api/pm/daily/{daily_pm_identifier}/close (PUT / POST fallback)
  async closeInspectionChecksheet(inspectionIdentifier, payload = {}) {
    const endpoint = `/api/pm/daily/${encodeURIComponent(String(inspectionIdentifier))}/close`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'Daily PM checksheet approved and closed.',
      inspection: normalizeInspectionRecord(
        data?.daily_pm ?? data?.inspection ?? data
      ),
    };
  },

  // PATCH /api/pm/daily/{daily_pm_identifier}/approve (PUT / POST fallback)
  async approveInspectionChecksheet(inspectionIdentifier, payload = {}) {
    const endpoint = `/api/pm/daily/${encodeURIComponent(String(inspectionIdentifier))}/approve`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'Daily PM checksheet approved and closed.',
      inspection: normalizeInspectionRecord(
        data?.daily_pm ?? data?.inspection ?? data
      ),
    };
  },

  // PATCH /api/pm/daily/{daily_pm_identifier}/reject (PUT / POST fallback)
  async rejectInspectionChecksheet(inspectionIdentifier, payload = {}) {
    const endpoint = `/api/pm/daily/${encodeURIComponent(String(inspectionIdentifier))}/reject`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'Daily PM checksheet rejected.',
      inspection: normalizeInspectionRecord(
        data?.daily_pm ?? data?.inspection ?? data
      ),
    };
  },

  // =========================================================================
  // Auxiliary PM APIs (/api/pm/auxiliary/...) — MTC, HOPPER_DRYER, VACUUM_LOADER
  // =========================================================================

  // GET /api/pm/auxiliary/checkpoints
  async fetchAuxiliaryCheckpoints(params = {}) {
    const qs = buildQueryString(params);
    const data = await apiClient.get(`/api/pm/auxiliary/checkpoints${qs}`);
    const rawList = Array.isArray(data?.checkpoints)
      ? data.checkpoints
      : Array.isArray(data)
        ? data
        : [];
    return rawList.map(normalizeInspectionCheckpoint).filter(Boolean);
  },

  // GET /api/pm/auxiliary (auto-paginate remaining pages in parallel)
  async fetchAuxiliaryPms(params = {}, requestOptions = {}) {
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
    const firstData = await apiClient.get(
      `/api/pm/auxiliary${qs}`,
      requestOptions
    );
    const collected = [...unwrapItems(firstData)];
    const totalPages = Math.min(Number(firstData?.total_pages ?? 1) || 1, 20);

    if (!params?.page && totalPages > 1) {
      const pagePromises = [];
      for (let nextPage = 2; nextPage <= totalPages; nextPage += 1) {
        const nextQs = buildQueryString({ ...queryBase, page: nextPage });
        pagePromises.push(
          apiClient.get(`/api/pm/auxiliary${nextQs}`, requestOptions)
        );
      }
      const pageResults = await Promise.allSettled(pagePromises);
      pageResults.forEach((result) => {
        if (result.status === 'fulfilled') {
          const nextItems = unwrapItems(result.value);
          if (nextItems.length > 0) {
            collected.push(...nextItems);
          }
        }
      });
    }

    const items = collected.map(normalizeAuxiliaryPmRecord).filter(Boolean);
    return {
      items,
      total: firstData?.total ?? items.length,
      page: firstData?.page ?? requestedPage,
      page_size: firstData?.page_size ?? requestedPageSize,
      total_pages: totalPages,
    };
  },

  // GET /api/pm/auxiliary/{aux_pm_identifier}
  async fetchAuxiliaryPmById(auxPmIdentifier) {
    const data = await apiClient.get(
      `/api/pm/auxiliary/${encodeURIComponent(String(auxPmIdentifier))}`
    );
    return normalizeAuxiliaryPmRecord(data?.auxiliary_pm ?? data);
  },

  // POST /api/pm/auxiliary
  async createAuxiliaryPm(payload) {
    const data = await apiClient.post('/api/pm/auxiliary', payload);
    return {
      message: data?.message || 'Auxiliary PM schedule created successfully.',
      inspection: normalizeAuxiliaryPmRecord(data?.auxiliary_pm ?? data),
    };
  },

  // PUT /api/pm/auxiliary/{aux_pm_identifier}
  async updateAuxiliaryPmSchedule(auxPmIdentifier, payload) {
    const data = await apiClient.put(
      `/api/pm/auxiliary/${encodeURIComponent(String(auxPmIdentifier))}`,
      payload
    );
    return {
      message: data?.message || 'Auxiliary PM schedule updated successfully.',
      inspection: normalizeAuxiliaryPmRecord(data?.auxiliary_pm ?? data),
    };
  },

  // DELETE /api/pm/auxiliary/{aux_pm_identifier}
  async deleteAuxiliaryPmSchedule(auxPmIdentifier) {
    const data = await apiClient.delete(
      `/api/pm/auxiliary/${encodeURIComponent(String(auxPmIdentifier))}`
    );
    return {
      message: data?.message || 'Auxiliary PM schedule deleted successfully.',
      deletedInspectionId: data?.deleted_aux_pm_id ?? null,
      deletedInspectionCode:
        data?.deleted_aux_pm_code ?? String(auxPmIdentifier),
    };
  },

  // PATCH / PUT / POST /api/pm/auxiliary/{aux_pm_identifier}/fill
  async fillAuxiliaryPmChecksheet(auxPmIdentifier, payload) {
    const endpoint = `/api/pm/auxiliary/${encodeURIComponent(String(auxPmIdentifier))}/fill`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'Auxiliary PM checksheet draft saved.',
      inspection: normalizeAuxiliaryPmRecord(data?.auxiliary_pm ?? data),
    };
  },

  // PATCH / PUT / POST /api/pm/auxiliary/{aux_pm_identifier}/submit
  async submitAuxiliaryPmChecksheet(auxPmIdentifier, payload) {
    const endpoint = `/api/pm/auxiliary/${encodeURIComponent(String(auxPmIdentifier))}/submit`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message:
        data?.message || 'Auxiliary PM checksheet submitted for Engineer review.',
      inspection: normalizeAuxiliaryPmRecord(data?.auxiliary_pm ?? data),
    };
  },

  // PATCH / PUT / POST /api/pm/auxiliary/{aux_pm_identifier}/review
  async reviewAuxiliaryPmChecksheet(auxPmIdentifier, payload = {}) {
    const endpoint = `/api/pm/auxiliary/${encodeURIComponent(String(auxPmIdentifier))}/review`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message:
        data?.message ||
        'Auxiliary PM checksheet reviewed and forwarded to Admin.',
      inspection: normalizeAuxiliaryPmRecord(data?.auxiliary_pm ?? data),
    };
  },

  // PATCH / PUT / POST /api/pm/auxiliary/{aux_pm_identifier}/reject
  async rejectAuxiliaryPmChecksheet(auxPmIdentifier, payload = {}) {
    const endpoint = `/api/pm/auxiliary/${encodeURIComponent(String(auxPmIdentifier))}/reject`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'Auxiliary PM checksheet rejected.',
      inspection: normalizeAuxiliaryPmRecord(data?.auxiliary_pm ?? data),
    };
  },

  // PATCH / PUT / POST /api/pm/auxiliary/{aux_pm_identifier}/close
  async closeAuxiliaryPmChecksheet(auxPmIdentifier, payload = {}) {
    const endpoint = `/api/pm/auxiliary/${encodeURIComponent(String(auxPmIdentifier))}/close`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'Auxiliary PM checksheet approved and closed.',
      inspection: normalizeAuxiliaryPmRecord(data?.auxiliary_pm ?? data),
    };
  },

  // PATCH / PUT / POST /api/pm/auxiliary/{aux_pm_identifier}/approve
  async approveAuxiliaryPmChecksheet(auxPmIdentifier, payload = {}) {
    const endpoint = `/api/pm/auxiliary/${encodeURIComponent(String(auxPmIdentifier))}/approve`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'Auxiliary PM checksheet approved and closed.',
      inspection: normalizeAuxiliaryPmRecord(data?.auxiliary_pm ?? data),
    };
  },
};

export default inspectionApiService;
