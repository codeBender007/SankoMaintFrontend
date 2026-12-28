import { loadFromStorage, saveToStorage } from '../../../utils/storage';

export const MACHINE_CHECKSHEETS_STORAGE_KEY = 'sanko_gosei_machine_checksheets_v3';

// Simplified linear workflow states:
// Draft -> Submitted -> Engineer Approved -> Closed
export const CHECKSHEET_WORKFLOW_STATUSES = [
  'Scheduled',
  'Draft',
  'In Progress',
  'Rework Required',
  'Rejected by Engineer',
  'Rejected by Admin',
  'Rejected',
  'Submitted',
  'Engineer Approved',
  'Closed',
];

export const CHECKSHEET_STATUS_VARIANTS = {
  Scheduled: 'blue',
  Draft: 'slate',
  'In Progress': 'orange',
  'Rework Required': 'red',
  'Rejected by Engineer': 'red',
  'Rejected by Admin': 'red',
  Rejected: 'red',
  Submitted: 'orange',
  'Engineer Approved': 'blue',
  Closed: 'green',
};

// Centralized RBAC mapping for the 4-step Inspection workflow:
// 1. Admin / Engineer: Create & Assign schedule to Technician
// 2. Assigned Technician: Fill & Submit checksheet
// 3. Engineer: Review checksheet (Pass / Rework)
// 4. Admin: Final Approval & Close
// Production Engineer: Blocked from Inspection schedule & checksheet actions
export const getMachineChecksheetPermissions = (hasPermission, activeRole = '') => {
  const normRole = String(activeRole || '').trim().toLowerCase();
  if (normRole) {
    const isAdmin = normRole === 'admin';
    const isProdEng = normRole === 'production engineer';
    const isEngineer = normRole === 'engineer';
    const isTechnician = normRole === 'technician';

    if (isProdEng) {
      return {
        canView: false,
        canManageSchedules: false,
        canFillAndSubmit: false,
        canEngineerReview: false,
        canAdminApprove: false,
        canViewHistory: false,
      };
    }

    if (isAdmin || isEngineer || isTechnician) {
      return {
        canView: true,
        canManageSchedules: isAdmin || isEngineer,
        canFillAndSubmit: isTechnician,
        canEngineerReview: isEngineer,
        canAdminApprove: isAdmin,
        canViewHistory: true,
      };
    }
  }

  const canView = Boolean(hasPermission('inspections.view'));

  return {
    canView,
    canManageSchedules:
      canView && Boolean(hasPermission('inspections.manage_schedule')),
    canFillAndSubmit:
      canView && Boolean(hasPermission('inspections.fill_submit')),
    canEngineerReview:
      canView && Boolean(hasPermission('inspections.engineer_review')),
    canAdminApprove:
      canView && Boolean(hasPermission('inspections.admin_approve')),
    canViewHistory: canView,
  };
};

export const createInitialRevisions = () =>
  Array.from({ length: 5 }, () => ({
    sNo: '',
    description: '',
    revisionNo: '',
    revisionDate: '',
  }));

export const formatDisplayTimestamp = (date = new Date()) =>
  date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

export const formatIsoDate = (date = new Date()) => {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

// Uses only the original checksheet's data fields plus optional scheduled task linkage
export const createEmptyChecksheetDraft = (
  machine,
  inspectionDate = formatIsoDate(),
  scheduleMeta = null
) => ({
  recordId: null,
  machineId: machine?.id || '',
  machineName: machine?.name || '',
  equipmentType: machine?.equipmentType || 'Injection Moulding Machine',
  line: machine?.line || '',
  inspectionDate: scheduleMeta?.scheduledDueDate || inspectionDate,
  taskId: scheduleMeta?.taskId || '',
  scheduleId: scheduleMeta?.scheduleId || '',
  frequency: scheduleMeta?.frequency || '',
  scheduledDueDate: scheduleMeta?.scheduledDueDate || '',
  assignedTechnician: scheduleMeta?.technicianName || '',
  assignedTechnicianCode: scheduleMeta?.technicianCode || '',
  assignedTechnicianId: scheduleMeta?.technicianId || null,
  status: 'Draft',
  marks: {},
  dataValues: {},
  performedBy: {},
  verifiedBy: {},
  observations: {},
  revisions: createInitialRevisions(),
  submittedBy: '',
  submittedByCode: '',
  submittedAt: '',
  reviewedBy: '',
  reviewedAt: '',
  engineerRemarks: '',
  approvedBy: '',
  approvedAt: '',
  adminRemarks: '',
});

// Summarizes Pass / Fail from the original 31-day checksheet marks ('OK', 'NG', 'NA')
export const summarizeChecksheetMarks = (marks = {}) => {
  const values = Object.values(marks || {}).filter(Boolean);
  const okCount = values.filter((v) => v === 'OK').length;
  const ngCount = values.filter((v) => v === 'NG').length;
  const naCount = values.filter((v) => v === 'NA').length;

  return {
    totalMarked: values.length,
    passCount: okCount,
    failCount: ngCount,
    naCount,
    overallResult: ngCount > 0 ? 'Fail' : okCount > 0 || naCount > 0 ? 'Pass' : 'Draft',
  };
};

// Mock Machine Management Checksheet records (separate from PM Maintenance History)
export const initialMachineChecksheetRecords = [
  {
    recordId: 'CHK-2026-101',
    machineId: 'IMM-01',
    machineName: 'Toshiba 180T Injection',
    equipmentType: 'Injection Moulding Machine',
    line: 'Line A - Automotive',
    inspectionDate: '2026-11-28',
    status: 'Closed',
    marks: {
      '1-28': 'OK',
      '2-28': 'OK',
      '3-28': 'OK',
      '4-28': 'OK',
      '5-28': 'OK',
      '6-28': 'OK',
      '7-28': 'OK',
      '8-28': 'OK',
      '9-28': 'OK',
      '10-28': 'OK',
    },
    performedBy: { 28: 'SN' },
    verifiedBy: { 28: 'KM' },
    observations: {
      '1-date': '28.11.2026',
      '1-cpNo': '1',
      '1-obs': 'All daily checkpoints verified normal',
    },
    revisions: createInitialRevisions(),
    submittedBy: 'Suresh Nair',
    submittedByCode: 'TECH-01',
    submittedAt: '28 Nov 2026, 02:15 PM',
    reviewedBy: 'Karan Mehta',
    reviewedAt: '28 Nov 2026, 04:10 PM',
    engineerRemarks: 'Verified clamping interlocks, oil temp, and electrical cabinet readings.',
    approvedBy: 'Rajesh Kumar',
    approvedAt: '28 Nov 2026, 05:30 PM',
    adminRemarks: 'Inspection verified and closed.',
  },
  {
    recordId: 'CHK-2026-102',
    machineId: 'HAD-02',
    machineName: 'Hopper Air Dryer 02',
    equipmentType: 'Hot Air Dryer',
    line: 'Line A - Automotive',
    inspectionDate: '2026-11-30',
    status: 'Closed',
    marks: {
      '1-30': 'OK',
      '2-30': 'OK',
      '10-30': 'OK',
      '13-30': 'OK',
      '14-30': 'NG',
    },
    performedBy: { 30: 'DP' },
    verifiedBy: { 30: 'KM' },
    observations: {
      '1-date': '30.11.2026',
      '1-cpNo': '14',
      '1-obs': 'Intake filter clogged — cleaned & filter element replaced',
    },
    revisions: createInitialRevisions(),
    submittedBy: 'Deepak Patel',
    submittedByCode: 'TECH-02',
    submittedAt: '30 Nov 2026, 11:20 AM',
    reviewedBy: 'Karan Mehta',
    reviewedAt: '30 Nov 2026, 01:45 PM',
    engineerRemarks: 'Filter element replaced and airflow verified.',
    approvedBy: 'Rajesh Kumar',
    approvedAt: '30 Nov 2026, 04:05 PM',
    adminRemarks: 'Approved and closed.',
  },
  {
    recordId: 'CHK-2026-103',
    machineId: 'IMM-03',
    machineName: 'Fanuc Roboshot 150T',
    equipmentType: 'Injection Moulding Machine',
    line: 'Line A - Automotive',
    inspectionDate: '2026-12-03',
    status: 'Submitted',
    marks: {
      '1-3': 'OK',
      '2-3': 'OK',
      '6-3': 'OK',
      '10-3': 'OK',
      '22-3': 'NG',
    },
    performedBy: { 3: 'SN' },
    verifiedBy: {},
    observations: {
      '1-date': '03.12.2026',
      '1-cpNo': '22',
      '1-obs': 'Heater band Zone-2 terminal lug retorqued',
    },
    revisions: createInitialRevisions(),
    submittedBy: 'Suresh Nair',
    submittedByCode: 'TECH-01',
    submittedAt: '03 Dec 2026, 03:40 PM',
    reviewedBy: '',
    reviewedAt: '',
    engineerRemarks: '',
    approvedBy: '',
    approvedAt: '',
    adminRemarks: '',
  },
  {
    recordId: 'CHK-2026-104',
    machineId: 'TL-01',
    machineName: 'Twin Loader 01',
    equipmentType: 'Twin Loader',
    line: 'Line A - Automotive',
    inspectionDate: '2026-12-03',
    status: 'Engineer Approved',
    marks: {
      '1-3': 'OK',
      '2-3': 'OK',
      '10-3': 'OK',
      '13-3': 'OK',
    },
    performedBy: { 3: 'SN' },
    verifiedBy: { 3: 'KM' },
    observations: {},
    revisions: createInitialRevisions(),
    submittedBy: 'Suresh Nair',
    submittedByCode: 'TECH-01',
    submittedAt: '03 Dec 2026, 10:15 AM',
    reviewedBy: 'Karan Mehta',
    reviewedAt: '03 Dec 2026, 12:30 PM',
    engineerRemarks: 'Verified vacuum suction cycle and electrical panel earthing.',
    approvedBy: '',
    approvedAt: '',
    adminRemarks: '',
  },
];

export const checksheetService = {
  getAll() {
    return loadFromStorage(MACHINE_CHECKSHEETS_STORAGE_KEY, initialMachineChecksheetRecords);
  },

  saveAll(records) {
    saveToStorage(MACHINE_CHECKSHEETS_STORAGE_KEY, records);
  },

  generateNextRecordId(records) {
    const maxNum = records.reduce((max, rec) => {
      const match = String(rec.recordId || '').match(/CHK-\d{4}-(\d+)/);
      const num = match ? parseInt(match[1], 10) : 100;
      return Math.max(max, num);
    }, 100);
    return `CHK-2026-${String(maxNum + 1).padStart(3, '0')}`;
  },
};
