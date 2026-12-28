import apiClient from '../../../services/api';
import { PM_CHECKSHEET_ROWS } from '../machines/pmChecksheetData';
import {
  extractTextAndPmSpareParts,
  normalizePmSparePartsList,
} from '../machines/pmSparePartsUtils';

const PM_FREQ_DISPLAY = {
  M: 'Monthly',
  Q: 'Quarterly',
  H: 'Half-Yearly',
  Y: 'Yearly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  'half-yearly': 'Half-Yearly',
  yearly: 'Yearly',
};

const PM_STATUS_TO_UI = {
  OPEN: 'Scheduled',
  DRAFT: 'Draft',
  IN_PROGRESS: 'In Progress',
  PENDING_ENGINEER_REVIEW: 'Submitted for Engineer Review',
  PENDING_ADMIN_APPROVAL: 'Pending Admin Approval',
  REJECTED_BY_ENGINEER: 'Rejected by Engineer',
  REJECTED_BY_ADMIN: 'Rejected by Admin',
  REJECTED: 'Rejected',
  CLOSED: 'Closed',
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

export const extractPmApiError = (
  err,
  fallback = 'Unable to complete PM request.'
) => {
  if (!err) return fallback;
  if (err?.statusCode === 401 || err?.status === 401) {
    return 'Session expired or unauthorized. Please sign in again.';
  }
  if (err?.statusCode === 403 || err?.status === 403) {
    return (
      err?.data?.detail ||
      'You do not have permission to perform this PM action.'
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

export const normalizePmFrequencyLabel = (raw) => {
  if (!raw) return 'Quarterly';
  const key = String(raw).trim();
  return PM_FREQ_DISPLAY[key] || PM_FREQ_DISPLAY[key.toLowerCase()] || key;
};

const formatDateTimeShort = (val) => {
  if (!val) return '';
  const text = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text)) {
    return text.replace('T', ' ').slice(0, 16);
  }
  return text;
};


const toSheetResultSymbol = (val) => {
  if (!val) return '';
  const upper = String(val).trim().toUpperCase();
  if (upper === 'OK' || upper === 'PASS' || upper === '✓') return '✓';
  if (
    upper === 'NOT_OK' ||
    upper === 'NG' ||
    upper === 'FAIL' ||
    upper === 'X' ||
    upper === '✗' ||
    upper === '✕'
  ) {
    return '✗';
  }
  return '';
};

const toApiResultValue = (val) => {
  if (!val) return null;
  const upper = String(val).trim().toUpperCase();
  if (['OK', 'PASS', '✓', 'YES', 'Y'].includes(upper)) return 'OK';
  if (
    ['NOT_OK', 'NOTOK', 'NG', 'FAIL', 'FAILED', 'X', '✗', '✕', 'NO', 'N'].includes(
      upper
    )
  ) {
    return 'NOT_OK';
  }
  return null;
};

const PM_REV_MARKER = '\n__PM_REVISIONS__:';

export const serializePmRevisionDetails = (revisions = []) => {
  if (!Array.isArray(revisions)) return [];
  return revisions
    .map((r, idx) => ({
      rev_no: String(r?.revNo ?? r?.rev_no ?? r?.s_no ?? idx + 1).trim(),
      revision_detail: String(
        r?.detail ?? r?.revision_detail ?? r?.description ?? ''
      ).trim(),
      rev_date: String(
        r?.revDate ?? r?.rev_date ?? r?.revision_date ?? ''
      ).trim(),
    }))
    .filter((r) => r.rev_no || r.revision_detail || r.rev_date);
};

export const encodeTextWithPmRevisions = (baseText, revisions = []) => {
  const clean = String(baseText || '').trim();
  const rows = serializePmRevisionDetails(revisions);
  if (rows.length === 0) return clean || null;
  return `${clean}${PM_REV_MARKER}${JSON.stringify(rows)}`;
};

export const extractTextAndPmRevisions = (rawText) => {
  const text = String(rawText || '');
  const idx = text.indexOf('__PM_REVISIONS__:');
  if (idx === -1) {
    return { cleanText: text, embeddedRevisions: [] };
  }
  const cleanText = text.slice(0, idx).trim();
  const jsonPart = text.slice(idx + '__PM_REVISIONS__:'.length).trim();
  try {
    const parsed = JSON.parse(jsonPart);
    return {
      cleanText,
      embeddedRevisions: Array.isArray(parsed) ? parsed : [],
    };
  } catch {
    return { cleanText, embeddedRevisions: [] };
  }
};

const normalizePmRevisionList = (list) => {
  if (!Array.isArray(list) || list.length === 0) return [];
  return list
    .map((r, idx) => ({
      revNo: String(r?.rev_no ?? r?.revNo ?? r?.s_no ?? idx + 1).trim(),
      detail: String(
        r?.revision_detail ?? r?.detail ?? r?.description ?? ''
      ).trim(),
      revDate: String(
        r?.rev_date ?? r?.revDate ?? r?.revision_date ?? ''
      ).trim(),
    }))
    .filter((r) => r.revNo || r.detail || r.revDate);
};

// Map PMOut.items + nozzle/level readings into PMChecksheet.jsx `pmSheetData`
const buildSheetDataFromPmOut = (raw) => {
  const cells = {};
  const apiItems = Array.isArray(raw?.items) ? raw.items : [];

  apiItems.forEach((it) => {
    const sNo = String(it.s_no ?? '').trim();
    if (!sNo) return;
    if (sNo === '8-top' || sNo === '8a') {
      cells['8-top-obs'] = it.observation_before_pm || '';
      cells['8-top-juge'] = toSheetResultSymbol(it.judgement);
      cells['8-top-action'] = it.action_taken_after_pm || '';
      cells['8-top-decision'] = toSheetResultSymbol(it.decision);
      return;
    }
    if (sNo === '8-bot' || sNo === '8b') {
      cells['8-bot-obs'] = it.observation_before_pm || '';
      cells['8-bot-juge'] = toSheetResultSymbol(it.judgement);
      cells['8-bot-action'] = it.action_taken_after_pm || '';
      cells['8-bot-decision'] = toSheetResultSymbol(it.decision);
      return;
    }
    cells[`${sNo}-obs`] = it.observation_before_pm || '';
    cells[`${sNo}-juge`] = toSheetResultSymbol(it.judgement);
    cells[`${sNo}-action`] = it.action_taken_after_pm || '';
    cells[`${sNo}-decision`] = toSheetResultSymbol(it.decision);
  });

  if (raw?.nozzle_top) cells['22-nozzle-top'] = raw.nozzle_top;
  if (raw?.nozzle_bottom) cells['22-nozzle-bottom'] = raw.nozzle_bottom;
  if (raw?.nozzle_opr) cells['22-nozzle-opr'] = raw.nozzle_opr;
  if (raw?.nozzle_nopr) cells['22-nozzle-nopr'] = raw.nozzle_nopr;

  if (raw?.level_rear) cells['31-level-rear'] = raw.level_rear;
  if (raw?.level_front) cells['31-level-front'] = raw.level_front;
  if (raw?.level_left) cells['31-level-left'] = raw.level_left;
  if (raw?.level_right) cells['31-level-right'] = raw.level_right;

  // Hydrate Row 41 Core MTC & Cavity MTC readings from top-level fields or s_no='41' observation_before_pm
  const hydrateMtcBlock = (prefix, obj) => {
    if (!obj || typeof obj !== 'object') return;
    if (obj.h1 != null && String(obj.h1).trim() !== '') {
      cells[`41-${prefix}-h1`] = String(obj.h1).trim();
    }
    if (obj.h2 != null && String(obj.h2).trim() !== '') {
      cells[`41-${prefix}-h2`] = String(obj.h2).trim();
    }
    if (obj.h3 != null && String(obj.h3).trim() !== '') {
      cells[`41-${prefix}-h3`] = String(obj.h3).trim();
    }
    if (obj.avg != null && String(obj.avg).trim() !== '') {
      cells[`41-${prefix}-avg`] = String(obj.avg).trim();
    }
  };
  const row41ObsRaw = cells['41-obs'];
  if (typeof row41ObsRaw === 'string' && row41ObsRaw.trim().startsWith('{')) {
    try {
      const parsed41 = JSON.parse(row41ObsRaw);
      hydrateMtcBlock('core', parsed41?.core_mtc || parsed41?.coreMtc);
      hydrateMtcBlock('cavity', parsed41?.cavity_mtc || parsed41?.cavityMtc);
    } catch {
      // ignore non-JSON observation text
    }
  }
  hydrateMtcBlock('core', raw?.core_mtc || raw?.coreMtc);
  hydrateMtcBlock('cavity', raw?.cavity_mtc || raw?.cavityMtc);

  // Hydrate Row 41 flat backend columns (PMOut: core_mtc_*, cavity_mtc_*)
  const flatMtcMap = [
    ['core_mtc_h1', '41-core-h1'],
    ['core_mtc_h2', '41-core-h2'],
    ['core_mtc_h3', '41-core-h3'],
    ['core_mtc_avg', '41-core-avg'],
    ['cavity_mtc_h1', '41-cavity-h1'],
    ['cavity_mtc_h2', '41-cavity-h2'],
    ['cavity_mtc_h3', '41-cavity-h3'],
    ['cavity_mtc_avg', '41-cavity-avg'],
  ];
  flatMtcMap.forEach(([apiKey, cellKey]) => {
    if (raw?.[apiKey] != null && String(raw[apiKey]).trim() !== '') {
      cells[cellKey] = String(raw[apiKey]).trim();
    }
  });

  // Hydrate Row 3 (RS, ST, RT, RE, SE, TE) & Row 4 (N-E + extra cells)
  const row3ObsRaw = cells['3-obs'];
  if (typeof row3ObsRaw === 'string' && row3ObsRaw.trim().startsWith('{')) {
    try {
      const p3 = JSON.parse(row3ObsRaw);
      ['rs', 'st', 'rt', 're', 'se', 'te'].forEach((k) => {
        if (p3?.[k] != null && String(p3[k]).trim() !== '') {
          cells[`3-${k}`] = String(p3[k]).trim();
        }
      });
    } catch {
      // ignore non-JSON
    }
  }
  ['rs', 'st', 'rt', 're', 'se', 'te'].forEach((k) => {
    const flatVal = raw?.[`volt_${k}`] ?? raw?.[k];
    if (flatVal != null && String(flatVal).trim() !== '') {
      cells[`3-${k}`] = String(flatVal).trim();
    }
  });

  const row4ObsRaw = cells['4-obs'];
  if (typeof row4ObsRaw === 'string' && row4ObsRaw.trim().startsWith('{')) {
    try {
      const p4 = JSON.parse(row4ObsRaw);
      if (p4?.ne != null && String(p4.ne).trim() !== '') {
        cells['4-ne'] = String(p4.ne).trim();
      }
      if (p4?.col2 != null && String(p4.col2).trim() !== '') {
        cells['4-c2'] = String(p4.col2).trim();
      }
      if (p4?.col3 != null && String(p4.col3).trim() !== '') {
        cells['4-c3'] = String(p4.col3).trim();
      }
      if (p4?.col4 != null && String(p4.col4).trim() !== '') {
        cells['4-c4'] = String(p4.col4).trim();
      }
    } catch {
      // ignore non-JSON
    }
  }
  const flatVoltNe = raw?.volt_ne ?? raw?.ne ?? raw?.n_e;
  if (flatVoltNe != null && String(flatVoltNe).trim() !== '') {
    cells['4-ne'] = String(flatVoltNe).trim();
  }

  return {
    machineNo: `${raw?.machine_id ?? ''}${raw?.machine_name ? ` - ${raw.machine_name}` : ''}`,
    model: raw?.model || '',
    dateOfInsp: raw?.date_of_insp || '',
    inspectedBy:
      raw?.reviewed_by_user?.full_name ||
      raw?.verified_by ||
      raw?.inspected_by ||
      '',
    startTime: raw?.start_time || '',
    endTime: raw?.end_time || '',
    selectedMonth: raw?.month_code || '',
    otherAbnormalities:
      extractTextAndPmRevisions(
        raw?.other_abnormalities || raw?.technician_remarks || ''
      ).cleanText,
    checkedBy: raw?.checked_by || raw?.submitted_by_user?.full_name || '',
    verifiedBy: raw?.verified_by || raw?.reviewed_by_user?.full_name || '',
    cells,
  };
};

// Map PMChecksheet.jsx `sheet` into PMFillSubmitRequest payload
export const buildPmFillPayloadFromSheet = (sheet = {}, remarks = '') => {
  const cells = sheet?.cells || {};
  const items = [];

  PM_CHECKSHEET_ROWS.forEach((row) => {
    if (row.isHeaterRow) {
      const topObs = cells['8-top-obs'] || '';
      const topJuge = toApiResultValue(cells['8-top-juge']);
      const topAct = cells['8-top-action'] || '';
      const topDec = toApiResultValue(cells['8-top-decision']);
      if (topObs || topJuge || topAct || topDec) {
        items.push({
          s_no: '8-top',
          area: row.areaGroup || 'IMM',
          check_point: `${row.checkpoint} (Tightness & Contact)`,
          procedure_text: row.procedure || null,
          checking_method: row.method || null,
          specification: row.specification || null,
          frequency: row.freq || 'Q',
          observation_before_pm: topObs || null,
          judgement: topJuge,
          action_taken_after_pm: topAct || null,
          decision: topDec,
        });
      }
      const botObs = cells['8-bot-obs'] || '';
      const botJuge = toApiResultValue(cells['8-bot-juge']);
      const botAct = cells['8-bot-action'] || '';
      const botDec = toApiResultValue(cells['8-bot-decision']);
      if (botObs || botJuge || botAct || botDec) {
        items.push({
          s_no: '8-bot',
          area: row.areaGroup || 'IMM',
          check_point: `${row.checkpoint} (Heater & SSR Current)`,
          procedure_text: row.procedure || null,
          checking_method: row.method || null,
          specification: row.specification || null,
          frequency: row.freq || 'Q',
          observation_before_pm: botObs || null,
          judgement: botJuge,
          action_taken_after_pm: botAct || null,
          decision: botDec,
        });
      }
      return;
    }

    let obs = cells[`${row.no}-obs`] || '';
    const juge = toApiResultValue(cells[`${row.no}-juge`]);
    const act = cells[`${row.no}-action`] || '';
    const dec = toApiResultValue(cells[`${row.no}-decision`]);

    if (row.observationType === 'voltage3Phase') {
      const v3 = {
        rs: String(cells['3-rs'] || '').trim(),
        st: String(cells['3-st'] || '').trim(),
        rt: String(cells['3-rt'] || '').trim(),
        re: String(cells['3-re'] || '').trim(),
        se: String(cells['3-se'] || '').trim(),
        te: String(cells['3-te'] || '').trim(),
      };
      if (Object.values(v3).some(Boolean)) {
        obs = JSON.stringify(v3);
      }
    } else if (row.observationType === 'voltageNE') {
      const v4 = {
        ne: String(cells['4-ne'] || '').trim(),
        col2: String(cells['4-c2'] || '').trim(),
        col3: String(cells['4-c3'] || '').trim(),
        col4: String(cells['4-c4'] || '').trim(),
      };
      if (Object.values(v4).some(Boolean)) {
        obs = JSON.stringify(v4);
      }
    } else if (row.observationType === 'mtcHeater') {
      const coreMtc = {
        h1: String(cells['41-core-h1'] || '').trim(),
        h2: String(cells['41-core-h2'] || '').trim(),
        h3: String(cells['41-core-h3'] || '').trim(),
        avg: String(cells['41-core-avg'] || '').trim(),
      };
      const cavityMtc = {
        h1: String(cells['41-cavity-h1'] || '').trim(),
        h2: String(cells['41-cavity-h2'] || '').trim(),
        h3: String(cells['41-cavity-h3'] || '').trim(),
        avg: String(cells['41-cavity-avg'] || '').trim(),
      };
      const hasAnyMtc =
        Object.values(coreMtc).some(Boolean) ||
        Object.values(cavityMtc).some(Boolean);
      if (hasAnyMtc) {
        obs = JSON.stringify({ core_mtc: coreMtc, cavity_mtc: cavityMtc });
      }
    }

    if (obs || juge || act || dec) {
      items.push({
        s_no: String(row.no),
        area: row.areaGroup || 'IMM',
        check_point: row.checkpoint || `Check Point ${row.no}`,
        procedure_text: row.procedure || null,
        checking_method: row.method || null,
        specification: row.specification || null,
        frequency: row.freq || 'Q',
        observation_before_pm: obs || null,
        judgement: juge,
        action_taken_after_pm: act || null,
        decision: dec,
      });
    }
  });

  const serializedRevisions = serializePmRevisionDetails(
    sheet?.revisionDetails || []
  );
  const encodedOtherAbn = encodeTextWithPmRevisions(
    sheet?.otherAbnormalities || '',
    sheet?.revisionDetails || []
  );
  const apiSparePartsUsed = normalizePmSparePartsList(
    sheet?.sparePartsUsed || []
  )
    .filter((sp) => sp.partId != null && !Number.isNaN(Number(sp.partId)))
    .map((sp) => ({
      PartId: Number(sp.partId),
      quantity_used: Number(sp.quantityUsed),
    }));

  const cleanCell = (key) => String(cells[key] || '').trim() || null;

  return {
    model: sheet?.model || null,
    date_of_insp: sheet?.dateOfInsp || null,
    inspected_by: sheet?.inspectedBy || null,
    start_time: sheet?.startTime || null,
    end_time: sheet?.endTime || null,
    month_code: sheet?.selectedMonth || null,
    other_abnormalities: encodedOtherAbn,
    nozzle_top: cells['22-nozzle-top'] || null,
    nozzle_bottom: cells['22-nozzle-bottom'] || null,
    nozzle_opr: cells['22-nozzle-opr'] || null,
    nozzle_nopr: cells['22-nozzle-nopr'] || null,
    level_rear: cells['31-level-rear'] || null,
    level_front: cells['31-level-front'] || null,
    level_left: cells['31-level-left'] || null,
    level_right: cells['31-level-right'] || null,
    // Row 3 & Row 4: Voltage / Earthing readings (PMFillSubmitRequest flat fields)
    volt_rs: cleanCell('3-rs'),
    volt_st: cleanCell('3-st'),
    volt_rt: cleanCell('3-rt'),
    volt_re: cleanCell('3-re'),
    volt_se: cleanCell('3-se'),
    volt_te: cleanCell('3-te'),
    volt_ne: cleanCell('4-ne'),
    // Row 41: Core MTC & Cavity MTC readings (PMFillSubmitRequest flat fields)
    core_mtc_h1: cleanCell('41-core-h1'),
    core_mtc_h2: cleanCell('41-core-h2'),
    core_mtc_h3: cleanCell('41-core-h3'),
    core_mtc_avg: cleanCell('41-core-avg'),
    cavity_mtc_h1: cleanCell('41-cavity-h1'),
    cavity_mtc_h2: cleanCell('41-cavity-h2'),
    cavity_mtc_h3: cleanCell('41-cavity-h3'),
    cavity_mtc_avg: cleanCell('41-cavity-avg'),
    checked_by: sheet?.checkedBy || null,
    technician_remarks: remarks || sheet?.otherAbnormalities || null,
    items,
    ...(Array.isArray(sheet?.sparePartsUsed)
      ? { spare_parts_used: apiSparePartsUsed }
      : {}),
    ...(serializedRevisions.length > 0
      ? {
        revision_details: serializedRevisions,
        revision_history: serializedRevisions,
      }
      : {}),
  };
};

export const normalizePmRecord = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  const pmId = raw.pm_code || (raw.pm_id != null ? String(raw.pm_id) : '');
  const rawStatus = String(raw.status || 'OPEN').toUpperCase();
  const uiStatus = PM_STATUS_TO_UI[rawStatus] || raw.status_display || 'Scheduled';
  const frequency = normalizePmFrequencyLabel(raw.frequency);
  const apiItems = Array.isArray(raw.items) ? raw.items : [];

  const checklistItems = apiItems.map((it) => {
    const isFail =
      String(it.judgement || '').toUpperCase() === 'NOT_OK' ||
      String(it.decision || '').toUpperCase() === 'NOT_OK';
    return {
      id: it.pm_item_id || it.s_no,
      sNo: it.s_no,
      task: `${it.s_no}. ${it.check_point}`,
      area: it.area,
      result: isFail ? 'Fail' : 'Pass',
      paramLabel: it.checking_method || 'Observation',
      paramValue: it.observation_before_pm || it.judgement || 'OK',
      remarks: it.action_taken_after_pm || '',
    };
  });

  const hasFailures = checklistItems.some((i) => i.result === 'Fail');
  const assignedTechName =
    raw.assigned_technician_user?.full_name ||
    raw.inspected_by ||
    'All Technicians';
  const assignedTechCode = raw.assigned_technician_user?.employee_code || '';
  const assignedEngName =
    raw.assigned_engineer_user?.full_name ||
    raw.created_by_user?.full_name ||
    'Engineer';

  const { cleanText: cleanOtherAbnWithSp, embeddedRevisions: techRevs } =
    extractTextAndPmRevisions(raw.other_abnormalities || '');
  const { cleanText: cleanOtherAbn, sparePartsUsed: embeddedSpareParts } =
    extractTextAndPmSpareParts(cleanOtherAbnWithSp);
  const { cleanText: cleanTechRemarksWithSp, embeddedRevisions: techRemRevs } =
    extractTextAndPmRevisions(raw.technician_remarks || '');
  const { cleanText: cleanTechRemarks, sparePartsUsed: remSpareParts } =
    extractTextAndPmSpareParts(cleanTechRemarksWithSp);
  const { cleanText: cleanEngRemarks, embeddedRevisions: engRevs } =
    extractTextAndPmRevisions(raw.engineer_remarks || '');
  const { cleanText: cleanAdminRemarks, embeddedRevisions: adminRevs } =
    extractTextAndPmRevisions(raw.admin_remarks || '');

  const directApiSpareParts = normalizePmSparePartsList(
    raw.spare_parts_used || raw.sparePartsUsed || []
  );
  const resolvedSparePartsUsed =
    directApiSpareParts.length > 0
      ? directApiSpareParts
      : embeddedSpareParts.length > 0
        ? embeddedSpareParts
        : remSpareParts;

  const directApiRevs = normalizePmRevisionList(
    raw.revision_details ||
    raw.revision_history ||
    raw.revisions ||
    raw.revision_rows ||
    []
  );

  const resolvedRevisionDetails =
    normalizePmRevisionList(adminRevs).length > 0
      ? normalizePmRevisionList(adminRevs)
      : normalizePmRevisionList(engRevs).length > 0
        ? normalizePmRevisionList(engRevs)
        : normalizePmRevisionList(techRevs).length > 0
          ? normalizePmRevisionList(techRevs)
          : normalizePmRevisionList(techRemRevs).length > 0
            ? normalizePmRevisionList(techRemRevs)
            : directApiRevs;

  return {
    ...raw,
    pm_id: raw.pm_id ?? null,
    pm_code: raw.pm_code ?? pmId,
    pmId,
    createdAt: raw.created_at
      ? new Date(raw.created_at).getTime() || Number(raw.pm_id) || 0
      : Number(raw.pm_id) || 0,
    machineId: raw.machine_id != null ? String(raw.machine_id) : '',
    machineName: raw.machine_name || '',
    line: raw.main_machine || 'Production Line',
    model:
      raw.model ||
      raw.machine_model ||
      raw.model_no ||
      raw.model_name ||
      raw.machine?.model ||
      raw.machine?.Model ||
      '',
    frequency,
    frequencyCode: raw.frequency || 'Q',
    scheduledDate: raw.start_date || raw.date_of_insp || '',
    startDate: raw.start_date || raw.date_of_insp || '',
    stopDate: raw.end_date || raw.stop_date || '',
    endDate: raw.end_date || raw.stop_date || '',
    scheduledTime: raw.start_time || '10:00',
    pmSchedule: `${raw.date_of_insp || ''}${raw.start_time ? ` • ${raw.start_time}` : ''}`,
    inspectionDate: raw.date_of_insp || '',
    assignedTechnician: assignedTechName,
    assignedTechnicianId: raw.assigned_technician_id ?? null,
    assignedTechnicianCode: assignedTechCode,
    assignedEngineer: assignedEngName,
    assignedEngineerId: raw.assigned_engineer_id ?? null,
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
    hasFailures,
    checklistItems,
    revisionDetails: resolvedRevisionDetails,
    sparePartsUsed: resolvedSparePartsUsed,
    pmSheetData: {
      ...buildSheetDataFromPmOut(raw),
      otherAbnormalities: cleanOtherAbn || '',
      sparePartsUsed: resolvedSparePartsUsed,
    },
    finalRemarks: cleanTechRemarks || cleanOtherAbn || '',
    submittedBy:
      raw.submitted_by_user?.full_name || raw.checked_by || assignedTechName,
    submissionDate: formatDateTimeShort(raw.submitted_at),
    reviewedBy: raw.reviewed_by_user?.full_name || raw.verified_by || '',
    reviewedAt: formatDateTimeShort(raw.reviewed_at),
    engineerRemarks: cleanEngRemarks,
    adminRemarks: cleanAdminRemarks,
    rejectionReason: raw.rejection_reason || '',
    closedBy:
      raw.closed_by_user?.full_name || raw.approved_by_user?.full_name || '',
    closedAt: formatDateTimeShort(raw.closed_at || raw.approved_at),
    supportingImages: [],
  };
};

const callWithMethodFallback = async (endpoint, payload, methods = ['patch', 'put', 'post']) => {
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

export const pmApiService = {
  // GET /api/pm (backend caps page_size at le=200; auto-paginate remaining pages in parallel)
  async fetchPmList(params = {}, requestOptions = {}) {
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
    const firstData = await apiClient.get(`/api/pm${qs}`, requestOptions);
    const collected = [...unwrapItems(firstData)];
    const totalPages = Math.min(Number(firstData?.total_pages ?? 1) || 1, 20);

    if (!params?.page && totalPages > 1) {
      const pagePromises = [];
      for (let nextPage = 2; nextPage <= totalPages; nextPage += 1) {
        const nextQs = buildQueryString({ ...queryBase, page: nextPage });
        pagePromises.push(apiClient.get(`/api/pm${nextQs}`, requestOptions));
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

    const items = collected.map(normalizePmRecord).filter(Boolean);
    return {
      items,
      total: firstData?.total ?? items.length,
      page: firstData?.page ?? requestedPage,
      page_size: firstData?.page_size ?? requestedPageSize,
      total_pages: totalPages,
    };
  },

  // GET /api/pm/{pm_identifier}
  async fetchPmById(pmIdentifier) {
    const data = await apiClient.get(
      `/api/pm/${encodeURIComponent(String(pmIdentifier))}`
    );
    return normalizePmRecord(data?.pm ?? data);
  },

  // POST /api/pm
  async createPm(payload) {
    const data = await apiClient.post('/api/pm', payload);
    return {
      message: data?.message || 'PM schedule created successfully.',
      pm: normalizePmRecord(data?.pm ?? data),
    };
  },

  // PUT /api/pm/{pm_identifier}
  async updatePmSchedule(pmIdentifier, payload) {
    const data = await apiClient.put(
      `/api/pm/${encodeURIComponent(String(pmIdentifier))}`,
      payload
    );
    return {
      message: data?.message || 'PM schedule updated successfully.',
      pm: normalizePmRecord(data?.pm ?? data),
    };
  },

  // DELETE /api/pm/{pm_identifier}
  async deletePmSchedule(pmIdentifier) {
    const data = await apiClient.delete(
      `/api/pm/${encodeURIComponent(String(pmIdentifier))}`
    );
    return {
      message: data?.message || 'PM schedule deleted successfully.',
      deletedPmId: data?.deleted_pm_id ?? null,
      deletedPmCode: data?.deleted_pm_code ?? String(pmIdentifier),
    };
  },

  // PATCH /api/pm/{pm_identifier}/fill (PUT fallback)
  async fillPmChecksheet(pmIdentifier, payload) {
    const endpoint = `/api/pm/${encodeURIComponent(String(pmIdentifier))}/fill`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put']);
    return {
      message: data?.message || 'PM checksheet draft saved.',
      pm: normalizePmRecord(data?.pm ?? data),
    };
  },

  // PATCH /api/pm/{pm_identifier}/submit (PUT / POST fallback)
  async submitPmChecksheet(pmIdentifier, payload) {
    const endpoint = `/api/pm/${encodeURIComponent(String(pmIdentifier))}/submit`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'PM checksheet submitted for Engineer review.',
      pm: normalizePmRecord(data?.pm ?? data),
    };
  },

  // PATCH /api/pm/{pm_identifier}/review (PUT / POST fallback)
  async reviewPmChecksheet(pmIdentifier, payload = {}) {
    const endpoint = `/api/pm/${encodeURIComponent(String(pmIdentifier))}/review`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'PM checksheet reviewed and forwarded to Admin.',
      pm: normalizePmRecord(data?.pm ?? data),
    };
  },

  // PATCH /api/pm/{pm_identifier}/close (PUT / POST fallback)
  async closePmChecksheet(pmIdentifier, payload = {}) {
    const endpoint = `/api/pm/${encodeURIComponent(String(pmIdentifier))}/close`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'PM checksheet approved and closed.',
      pm: normalizePmRecord(data?.pm ?? data),
    };
  },

  // PATCH /api/pm/{pm_identifier}/approve (PUT / POST fallback)
  async approvePmChecksheet(pmIdentifier, payload = {}) {
    const endpoint = `/api/pm/${encodeURIComponent(String(pmIdentifier))}/approve`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'PM checksheet approved and closed.',
      pm: normalizePmRecord(data?.pm ?? data),
    };
  },

  // PATCH /api/pm/{pm_identifier}/reject (PUT / POST fallback)
  async rejectPmChecksheet(pmIdentifier, payload = {}) {
    const endpoint = `/api/pm/${encodeURIComponent(String(pmIdentifier))}/reject`;
    const data = await callWithMethodFallback(endpoint, payload, ['patch', 'put', 'post']);
    return {
      message: data?.message || 'PM checksheet rejected.',
      pm: normalizePmRecord(data?.pm ?? data),
    };
  },
};

export default pmApiService;
