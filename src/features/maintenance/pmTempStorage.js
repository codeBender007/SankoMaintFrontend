import { createInitialRevisions } from '../machines/checksheetService';

// TODO: Set USE_TEMP_LOCAL_PM_STORAGE to false once the merged PM / Inspection
// backend APIs (/api/pm* and /api/inspections*) are finalized on SankoMaintBackend.
export const USE_TEMP_LOCAL_PM_STORAGE = true;

export const TEMP_PM_STORAGE_KEY = 'sanko_pm_schedules_temp';

const MONTH_CODES = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
];

const getMonthCodeFromDate = (dateStr) => {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.split('-');
  const idx = Number(parts[1]) - 1;
  return MONTH_CODES[idx] || '';
};

const formatNowShort = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
};

const readStore = () => {
  try {
    const raw = window.localStorage.getItem(TEMP_PM_STORAGE_KEY);
    if (!raw) return { pmItems: [], inspectionItems: [] };
    const parsed = JSON.parse(raw);
    return {
      pmItems: Array.isArray(parsed?.pmItems) ? parsed.pmItems : [],
      inspectionItems: Array.isArray(parsed?.inspectionItems)
        ? parsed.inspectionItems
        : [],
    };
  } catch {
    return { pmItems: [], inspectionItems: [] };
  }
};

const writeStore = (next) => {
  try {
    window.localStorage.setItem(
      TEMP_PM_STORAGE_KEY,
      JSON.stringify({
        pmItems: Array.isArray(next?.pmItems) ? next.pmItems : [],
        inspectionItems: Array.isArray(next?.inspectionItems)
          ? next.inspectionItems
          : [],
      })
    );
  } catch {
    // Ignore quota/storage errors
  }
};

const nextUnifiedPmCode = (store) => {
  const year = new Date().getFullYear();
  let maxNum = 0;
  const allCodes = [
    ...(store?.pmItems || []).map((item) => item?.pmId || item?.pm_code),
    ...(store?.inspectionItems || []).map(
      (item) => item?.scheduleId || item?.recordId || item?.inspection_code
    ),
  ];
  allCodes.forEach((code) => {
    const m = String(code || '').match(/(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  });
  return `PM-${year}-${String(maxNum + 1).padStart(3, '0')}`;
};

// ---------------------------------------------------------------------------
// PM (Quarterly / Half-Yearly / Yearly — STD/MNT/F06) Temporary Storage
// ---------------------------------------------------------------------------

export const loadTempPmItems = () => readStore().pmItems;

export const saveTempPmItems = (pmItems) => {
  const store = readStore();
  writeStore({ ...store, pmItems });
};

export const createTempPmRecord = (newTask) => {
  const store = readStore();
  const pmCode = nextUnifiedPmCode(store);
  const nowMs = Date.now();
  const scheduledDate = newTask.scheduledDate || '';
  const scheduledTime = newTask.scheduledTime || '10:00';
  const machineId = String(newTask.machineId ?? '');
  const machineName = newTask.machineName || '';
  const model = newTask.model || '';
  const frequency = newTask.frequency || 'Quarterly';

  const record = {
    pm_id: nowMs,
    createdAt: nowMs,
    checksheetType: 'pm',
    pm_code: pmCode,
    pmId: pmCode,
    machine_id: Number(machineId) || machineId,
    machineId,
    machineName,
    line: newTask.line || 'Production Line',
    model,
    frequency,
    scheduledDate,
    scheduledTime,
    pmSchedule: `${scheduledDate}${scheduledTime ? ` • ${scheduledTime}` : ''}`,
    inspectionDate: scheduledDate,
    assignedTechnician: newTask.assignedTechnician || 'All Technicians',
    assignedTechnicianId: null,
    assignedTechnicianCode: '',
    assignedEngineer: newTask.engineer || 'Engineer',
    assignedEngineerId: newTask.engineerId ?? null,
    rawStatus: 'OPEN',
    status: 'Scheduled',
    rejectedByRole: '',
    hasFailures: false,
    checklistItems: [],
    pmSheetData: {
      machineNo: `${machineId}${machineName ? ` - ${machineName}` : ''}`,
      model,
      dateOfInsp: scheduledDate,
      inspectedBy: '',
      startTime: scheduledTime,
      endTime: '',
      selectedMonth: getMonthCodeFromDate(scheduledDate),
      otherAbnormalities: newTask.notes || '',
      checkedBy: '',
      verifiedBy: '',
      cells: {},
    },
    finalRemarks: newTask.notes || '',
    submittedBy: '',
    submissionDate: '',
    reviewedBy: '',
    reviewedAt: '',
    engineerRemarks: '',
    adminRemarks: '',
    rejectionReason: '',
    closedBy: '',
    closedAt: '',
    supportingImages: [],
  };

  const nextPmItems = [record, ...store.pmItems];
  writeStore({ ...store, pmItems: nextPmItems });
  return { record, pmItems: nextPmItems };
};

export const updateTempPmRecord = (pmId, updates) => {
  const store = readStore();
  let updatedRecord = null;
  const nextPmItems = store.pmItems.map((item) => {
    if (item.pmId !== pmId && String(item.pm_id) !== String(pmId)) return item;
    const scheduledDate = updates.scheduledDate ?? item.scheduledDate;
    const scheduledTime = updates.scheduledTime ?? item.scheduledTime;
    const frequency = updates.frequency ?? item.frequency;
    const notes = updates.notes !== undefined ? updates.notes : item.finalRemarks;
    updatedRecord = {
      ...item,
      scheduledDate,
      scheduledTime,
      inspectionDate: scheduledDate,
      pmSchedule: `${scheduledDate}${scheduledTime ? ` • ${scheduledTime}` : ''}`,
      frequency,
      finalRemarks: notes,
      pmSheetData: {
        ...(item.pmSheetData || {}),
        dateOfInsp: scheduledDate,
        startTime: scheduledTime,
        selectedMonth:
          item.pmSheetData?.selectedMonth || getMonthCodeFromDate(scheduledDate),
        otherAbnormalities: notes,
      },
    };
    return updatedRecord;
  });
  writeStore({ ...store, pmItems: nextPmItems });
  return { record: updatedRecord, pmItems: nextPmItems };
};

export const deleteTempPmRecord = (pmId) => {
  const store = readStore();
  const nextPmItems = store.pmItems.filter(
    (item) => item.pmId !== pmId && String(item.pm_id) !== String(pmId)
  );
  writeStore({ ...store, pmItems: nextPmItems });
  return { pmItems: nextPmItems };
};

export const fillTempPmRecord = (pmId, sheet, remarks = '') => {
  const store = readStore();
  let updatedRecord = null;
  const nextPmItems = store.pmItems.map((item) => {
    if (item.pmId !== pmId && String(item.pm_id) !== String(pmId)) return item;
    updatedRecord = {
      ...item,
      status: item.status === 'Scheduled' ? 'Draft' : item.status,
      rawStatus: 'DRAFT',
      model: sheet?.model || item.model || '',
      inspectionDate: sheet?.dateOfInsp || item.inspectionDate,
      finalRemarks: remarks || sheet?.otherAbnormalities || item.finalRemarks,
      pmSheetData: {
        ...(item.pmSheetData || {}),
        ...(sheet || {}),
      },
    };
    return updatedRecord;
  });
  writeStore({ ...store, pmItems: nextPmItems });
  return { record: updatedRecord, pmItems: nextPmItems };
};

export const submitTempPmRecord = (
  pmId,
  { sheet, remarks = '', submittedBy = '', checklistItems = [], hasFailures = false }
) => {
  const store = readStore();
  let updatedRecord = null;
  const nowStr = formatNowShort();
  const nextPmItems = store.pmItems.map((item) => {
    if (item.pmId !== pmId && String(item.pm_id) !== String(pmId)) return item;
    const wasAdminRejected =
      item.rejectedByRole === 'Admin' || item.status === 'Rejected by Admin';
    updatedRecord = {
      ...item,
      status: 'Submitted for Engineer Review',
      rawStatus: 'PENDING_ENGINEER_REVIEW',
      rejectedByRole: wasAdminRejected ? 'Admin' : '',
      model: sheet?.model || item.model || '',
      inspectionDate: sheet?.dateOfInsp || item.inspectionDate,
      finalRemarks: remarks || sheet?.otherAbnormalities || item.finalRemarks,
      checklistItems:
        Array.isArray(checklistItems) && checklistItems.length > 0
          ? checklistItems
          : item.checklistItems || [],
      hasFailures: Boolean(hasFailures),
      submittedBy: submittedBy || item.submittedBy || 'Technician',
      submissionDate: nowStr,
      pmSheetData: {
        ...(item.pmSheetData || {}),
        ...(sheet || {}),
        checkedBy: sheet?.checkedBy || submittedBy || item.pmSheetData?.checkedBy || '',
      },
    };
    return updatedRecord;
  });
  writeStore({ ...store, pmItems: nextPmItems });
  return { record: updatedRecord, pmItems: nextPmItems };
};

export const reviewTempPmRecord = (
  pmId,
  { reviewedBy = 'Engineer', engineerRemarks = '', model = '' }
) => {
  const store = readStore();
  let updatedRecord = null;
  const nowStr = formatNowShort();
  const nextPmItems = store.pmItems.map((item) => {
    if (item.pmId !== pmId && String(item.pm_id) !== String(pmId)) return item;
    const nextModel = model || item.model || item.pmSheetData?.model || '';
    updatedRecord = {
      ...item,
      status: 'Pending Admin Approval',
      rawStatus: 'PENDING_ADMIN_APPROVAL',
      rejectedByRole: '',
      model: nextModel,
      reviewedBy,
      verified_by: reviewedBy,
      reviewedAt: nowStr,
      engineerRemarks: String(engineerRemarks || '').trim(),
      pmSheetData: {
        ...(item.pmSheetData || {}),
        model: nextModel,
        inspectedBy: reviewedBy,
        verifiedBy: reviewedBy,
      },
    };
    return updatedRecord;
  });
  writeStore({ ...store, pmItems: nextPmItems });
  return { record: updatedRecord, pmItems: nextPmItems };
};

export const closeTempPmRecord = (
  pmId,
  { closedBy = 'Admin', adminRemarks = '' }
) => {
  const store = readStore();
  let updatedRecord = null;
  const nowStr = formatNowShort();
  const nextPmItems = store.pmItems.map((item) => {
    if (item.pmId !== pmId && String(item.pm_id) !== String(pmId)) return item;
    updatedRecord = {
      ...item,
      status: 'Closed',
      rawStatus: 'CLOSED',
      rejectedByRole: '',
      closedBy,
      closedAt: nowStr,
      adminRemarks:
        String(adminRemarks || '').trim() ||
        'Approved and formally closed by Admin.',
    };
    return updatedRecord;
  });
  writeStore({ ...store, pmItems: nextPmItems });
  return { record: updatedRecord, pmItems: nextPmItems };
};

export const rejectTempPmRecord = (
  pmId,
  { rejectedByRole = 'Engineer', reason = '' }
) => {
  const store = readStore();
  let updatedRecord = null;
  const isAdminReject =
    String(rejectedByRole || '').trim().toLowerCase() === 'admin';
  const trimmedReason =
    String(reason || '').trim() ||
    (isAdminReject
      ? 'Rejected by Admin. Please re-fill and re-submit.'
      : 'Rejected by Engineer. Please re-fill and re-submit.');

  const nextPmItems = store.pmItems.map((item) => {
    if (item.pmId !== pmId && String(item.pm_id) !== String(pmId)) return item;
    updatedRecord = {
      ...item,
      status: isAdminReject ? 'Rejected by Admin' : 'Rejected by Engineer',
      rawStatus: isAdminReject ? 'REJECTED_BY_ADMIN' : 'REJECTED_BY_ENGINEER',
      rejectedByRole: isAdminReject ? 'Admin' : 'Engineer',
      rejectionReason: trimmedReason,
      ...(isAdminReject
        ? { adminRemarks: trimmedReason }
        : { engineerRemarks: trimmedReason }),
    };
    return updatedRecord;
  });
  writeStore({ ...store, pmItems: nextPmItems });
  return { record: updatedRecord, pmItems: nextPmItems };
};

// ---------------------------------------------------------------------------
// Inspection (Daily / Weekly / Monthly — STD/MNT/F04) Temporary Storage
// ---------------------------------------------------------------------------

export const loadTempInspectionItems = () => readStore().inspectionItems;

export const saveTempInspectionItems = (inspectionItems) => {
  const store = readStore();
  writeStore({ ...store, inspectionItems });
};

export const createTempInspectionRecord = (schedulePayload) => {
  const store = readStore();
  const code = nextUnifiedPmCode(store);
  const nowMs = Date.now();
  const startDate =
    schedulePayload.startDate ||
    (schedulePayload.monthYear ? `${schedulePayload.monthYear}-01` : '');
  const monthYear = String(
    schedulePayload.monthYear || startDate || ''
  ).slice(0, 7);
  const machineId = String(schedulePayload.machineId ?? '');
  const machineName = schedulePayload.machineName || '';

  const record = {
    inspection_id: nowMs,
    createdAt: nowMs,
    checksheetType: 'inspection',
    inspection_code: code,
    scheduleId: code,
    recordId: code,
    taskId: code,
    machine_id: Number(machineId) || machineId,
    machineId,
    machineName,
    equipmentType: schedulePayload.equipmentType || 'Injection Moulding Machine',
    line: schedulePayload.line || 'Production Line',
    monthYear,
    inspectionDate: startDate,
    scheduledDueDate: startDate,
    startDate,
    endDate: '',
    frequency: schedulePayload.frequency || 'Daily',
    isActive: true,
    technicianId: null,
    technicianCode: '',
    technicianName: 'All Technicians',
    assignedTechnician: 'All Technicians',
    assignedTechnicianCode: '',
    assignedTechnicianId: null,
    engineerId: schedulePayload.engineerId ?? null,
    engineerName: schedulePayload.engineerName || 'Engineer',
    rawStatus: 'OPEN',
    status: 'Draft',
    rejectedByRole: '',
    statusDisplay: 'Draft',
    marks: {},
    dataValues: {},
    performedBy: {},
    verifiedBy: {},
    observations: {},
    revisions: createInitialRevisions(),
    preparedBy: '',
    approvedBy: '',
    submittedBy: '',
    submittedByCode: '',
    submittedAt: '',
    technicianRemarks: schedulePayload.notes || '',
    reviewedBy: '',
    reviewedAt: '',
    engineerRemarks: '',
    adminRemarks: '',
    rejectionReason: '',
    closedBy: '',
    closedAt: '',
    notes: schedulePayload.notes || '',
  };

  const nextInspectionItems = [record, ...store.inspectionItems];
  writeStore({ ...store, inspectionItems: nextInspectionItems });
  return { record, inspectionItems: nextInspectionItems };
};

export const updateTempInspectionRecord = (scheduleId, updates) => {
  const store = readStore();
  let updatedRecord = null;
  const nextInspectionItems = store.inspectionItems.map((item) => {
    if (
      item.scheduleId !== scheduleId &&
      item.recordId !== scheduleId &&
      String(item.inspection_id) !== String(scheduleId)
    ) {
      return item;
    }
    const startDate = updates.startDate ?? item.startDate;
    const monthYear = String(
      updates.monthYear || startDate || item.monthYear || ''
    ).slice(0, 7);
    updatedRecord = {
      ...item,
      startDate,
      inspectionDate: startDate,
      scheduledDueDate: startDate,
      monthYear,
      frequency: updates.frequency ?? item.frequency,
      notes: updates.notes !== undefined ? updates.notes : item.notes,
    };
    return updatedRecord;
  });
  writeStore({ ...store, inspectionItems: nextInspectionItems });
  return { record: updatedRecord, inspectionItems: nextInspectionItems };
};

export const deleteTempInspectionRecord = (scheduleId) => {
  const store = readStore();
  const nextInspectionItems = store.inspectionItems.filter(
    (item) =>
      item.scheduleId !== scheduleId &&
      item.recordId !== scheduleId &&
      String(item.inspection_id) !== String(scheduleId)
  );
  writeStore({ ...store, inspectionItems: nextInspectionItems });
  return { inspectionItems: nextInspectionItems };
};

const hasNgInMarks = (marks = {}) =>
  Object.values(marks || {}).some((val) => {
    const u = String(val || '').trim().toUpperCase();
    return u === 'NG' || u === 'NOT_OK' || u === 'FAIL' || u === 'X' || u === '✗';
  });

export const fillTempInspectionRecord = (targetId, draftPayload, actorName = '') => {
  const store = readStore();
  let updatedRecord = null;
  const nextInspectionItems = store.inspectionItems.map((item) => {
    if (
      item.recordId !== targetId &&
      item.scheduleId !== targetId &&
      item.taskId !== targetId &&
      String(item.inspection_id) !== String(targetId)
    ) {
      return item;
    }
    updatedRecord = {
      ...item,
      marks: draftPayload.marks ?? item.marks ?? {},
      dataValues: draftPayload.dataValues ?? item.dataValues ?? {},
      performedBy: draftPayload.performedBy ?? item.performedBy ?? {},
      verifiedBy: draftPayload.verifiedBy ?? item.verifiedBy ?? {},
      observations: draftPayload.observations ?? item.observations ?? {},
      revisions: draftPayload.revisions ?? item.revisions ?? createInitialRevisions(),
      preparedBy: draftPayload.preparedBy || actorName || item.preparedBy || '',
      technicianRemarks:
        draftPayload.technicianRemarks ?? item.technicianRemarks ?? '',
      status: item.status === 'Rejected by Engineer' || item.status === 'Rejected by Admin'
        ? item.status
        : 'Draft',
      rawStatus: 'DRAFT',
    };
    return updatedRecord;
  });
  writeStore({ ...store, inspectionItems: nextInspectionItems });
  return { record: updatedRecord, inspectionItems: nextInspectionItems };
};

export const submitTempInspectionRecord = (targetId, payload, actorName = '') => {
  const store = readStore();
  let updatedRecord = null;
  const nowStr = formatNowShort();
  const nextInspectionItems = store.inspectionItems.map((item) => {
    if (
      item.recordId !== targetId &&
      item.scheduleId !== targetId &&
      item.taskId !== targetId &&
      String(item.inspection_id) !== String(targetId)
    ) {
      return item;
    }
    const wasAdminRejected =
      item.rejectedByRole === 'Admin' || item.status === 'Rejected by Admin';
    const nextMarks = payload.marks ?? item.marks ?? {};
    const hasFailures = hasNgInMarks(nextMarks);
    updatedRecord = {
      ...item,
      marks: nextMarks,
      dataValues: payload.dataValues ?? item.dataValues ?? {},
      performedBy: payload.performedBy ?? item.performedBy ?? {},
      verifiedBy: payload.verifiedBy ?? item.verifiedBy ?? {},
      observations: payload.observations ?? item.observations ?? {},
      revisions: payload.revisions ?? item.revisions ?? createInitialRevisions(),
      preparedBy: payload.preparedBy || actorName || item.preparedBy || '',
      technicianRemarks:
        payload.technicianRemarks ?? item.technicianRemarks ?? '',
      submittedBy: actorName || payload.preparedBy || 'Technician',
      submittedAt: nowStr,
      submissionDate: nowStr,
      hasFailures,
      overallResult: hasFailures ? 'Fail' : 'Pass',
      status: 'Submitted',
      rawStatus: 'PENDING_ENGINEER_REVIEW',
      rejectedByRole: wasAdminRejected ? 'Admin' : '',
    };
    return updatedRecord;
  });
  writeStore({ ...store, inspectionItems: nextInspectionItems });
  return { record: updatedRecord, inspectionItems: nextInspectionItems };
};

export const reviewTempInspectionRecord = (
  recordId,
  engineerRemarks = '',
  actorName = 'Engineer'
) => {
  const store = readStore();
  let updatedRecord = null;
  const nowStr = formatNowShort();
  const initial = String(actorName || 'ENG')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 6);

  const nextInspectionItems = store.inspectionItems.map((item) => {
    if (
      item.recordId !== recordId &&
      item.scheduleId !== recordId &&
      String(item.inspection_id) !== String(recordId)
    ) {
      return item;
    }
    const nextVerifiedBy = { ...(item.verifiedBy || {}) };
    Object.keys(item.performedBy || {}).forEach((day) => {
      if (!nextVerifiedBy[day]) nextVerifiedBy[day] = initial;
    });
    updatedRecord = {
      ...item,
      verifiedBy: nextVerifiedBy,
      reviewedBy: actorName,
      reviewedAt: nowStr,
      engineerRemarks: String(engineerRemarks || '').trim(),
      status: 'Engineer Approved',
      rawStatus: 'PENDING_ADMIN_APPROVAL',
      rejectedByRole: '',
    };
    return updatedRecord;
  });
  writeStore({ ...store, inspectionItems: nextInspectionItems });
  return { record: updatedRecord, inspectionItems: nextInspectionItems };
};

export const closeTempInspectionRecord = (
  recordId,
  adminRemarks = '',
  actorName = 'Admin'
) => {
  const store = readStore();
  let updatedRecord = null;
  const nowStr = formatNowShort();
  const nextInspectionItems = store.inspectionItems.map((item) => {
    if (
      item.recordId !== recordId &&
      item.scheduleId !== recordId &&
      String(item.inspection_id) !== String(recordId)
    ) {
      return item;
    }
    updatedRecord = {
      ...item,
      approvedBy: actorName,
      closedBy: actorName,
      closedAt: nowStr,
      adminRemarks:
        String(adminRemarks || '').trim() || 'Approved and closed by Admin.',
      status: 'Closed',
      rawStatus: 'CLOSED',
      isActive: false,
      rejectedByRole: '',
    };
    return updatedRecord;
  });
  writeStore({ ...store, inspectionItems: nextInspectionItems });
  return { record: updatedRecord, inspectionItems: nextInspectionItems };
};

export const rejectTempInspectionRecord = (
  recordId,
  rejectedByRole = 'Engineer',
  remarks = ''
) => {
  const store = readStore();
  let updatedRecord = null;
  const isAdminReject =
    String(rejectedByRole || '').trim().toLowerCase() === 'admin';
  const trimmedRemarks =
    String(remarks || '').trim() ||
    (isAdminReject
      ? 'Rejected by Admin. Please re-fill and re-submit.'
      : 'Rejected by Engineer. Please re-fill and re-submit.');

  const nextInspectionItems = store.inspectionItems.map((item) => {
    if (
      item.recordId !== recordId &&
      item.scheduleId !== recordId &&
      String(item.inspection_id) !== String(recordId)
    ) {
      return item;
    }
    updatedRecord = {
      ...item,
      status: isAdminReject ? 'Rejected by Admin' : 'Rejected by Engineer',
      rawStatus: isAdminReject ? 'REJECTED_BY_ADMIN' : 'REJECTED_BY_ENGINEER',
      rejectedByRole: isAdminReject ? 'Admin' : 'Engineer',
      rejectionReason: trimmedRemarks,
      ...(isAdminReject
        ? { adminRemarks: trimmedRemarks }
        : { engineerRemarks: trimmedRemarks }),
    };
    return updatedRecord;
  });
  writeStore({ ...store, inspectionItems: nextInspectionItems });
  return { record: updatedRecord, inspectionItems: nextInspectionItems };
};
