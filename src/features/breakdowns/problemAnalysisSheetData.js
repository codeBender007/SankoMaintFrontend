import * as XLSX from 'xlsx';

export const createDefaultProblemAnalysisSheet = () => ({
  docNo: 'Doc. No.- STD/QA/F13',
  revNo: 'Rev.No.- 01',
  revDate: 'Rev. Date- 18.09.2026',

  problemDescription: '',
  dateOfOccurrence: '',
  teamMembers: '',
  machineName: '',

  foundAt: {
    INCOMING: false,
    FINAL: false,
    OTHERS: false,
    INPROCESS: false,
    CUSTOMER: false,
  },

  photoLeftUrl: null,
  photoRightUrl: null,

  immediateActions: [
    { sno: '', action: '', responsibility: '', date: '' },
    { sno: '', action: '', responsibility: '', date: '' },
    { sno: '', action: '', responsibility: '', date: '' },
    { sno: '', action: '', responsibility: '', date: '' },
    { sno: '', action: '', responsibility: '', date: '' },
  ],

  fiveWhy: {
    occurrence: ['', '', '', '', ''],
    outflow: ['', '', '', '', ''],
  },

  capaActions: [
    { sno: '', action: '', responsibility: '', date: '' },
    { sno: '', action: '', responsibility: '', date: '' },
    { sno: '', action: '', responsibility: '', date: '' },
    { sno: '', action: '', responsibility: '', date: '' },
    { sno: '', action: '', responsibility: '', date: '' },
    { sno: '', action: '', responsibility: '', date: '' },
  ],

  verificationCheckpoints: [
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
  ],

  effectivenessCheck: {
    month1: '',
    month2: '',
    month3: '',
  },

  horizontalDeployment: '',

  overallStatus: '',

  revisionRowYellow: {
    revisionNo: '01',
    revisionDetails:
      'Verified by Production Head / Maintenance HOD & Approved by Quality head check point added',
    revisionDate: '18.09.2026',
    revisedBy: 'Anand',
    approvedBy: 'Ankur',
  },

  revisionRowCurrent: {
    revisionNo: '',
    revisionDetails: '',
    revisionDate: '',
    revisedBy: '',
    approvedBy: '',
  },

  preparedBy: '',
  verifiedByHod: '',
  approvedByQaHod: '',
});

export const buildProblemAnalysisSheetFromReport = (report, breakdown = null) => {
  if (report?.problemAnalysisSheet) {
    const sheet = report.problemAnalysisSheet;
    const fallbackPrimary =
      sheet.photoLeftUrl ||
      report.problemImageUrl ||
      report.problem_image_url ||
      report.cloudinary_url ||
      report.cloudinaryUrl ||
      report.image_url ||
      report.imageUrl ||
      report.problemImages?.[0] ||
      null;
    const fallbackSecondary =
      sheet.photoRightUrl ||
      (report.problemImages?.[1] && report.problemImages[1] !== fallbackPrimary
        ? report.problemImages[1]
        : null);
    const isAdminActioned =
      report.status === 'Closed' || report.status === 'Rejected';
    const cleanVal = (v) => {
      const t = String(v || '').trim();
      return t === '-' || t === '—' ? '' : t;
    };
    const adminSignOffFallback = isAdminActioned
      ? cleanVal(
          report.approvedByName ||
            report.verifiedByName ||
            report.closedBy ||
            sheet.approvedByQaHod ||
            sheet.verifiedByHod
        )
      : '';
    return {
      ...sheet,
      problemDescription:
        breakdown?.problemDescription ||
        report.breakdown?.problem_description ||
        sheet.problemDescription ||
        report.problemDescription ||
        '',
      machineName:
        breakdown?.machineName ||
        report.machineName ||
        report.productName ||
        sheet.machineName ||
        '',
      photoLeftUrl: fallbackPrimary,
      photoRightUrl: fallbackSecondary,
      verifiedByHod:
        cleanVal(sheet.verifiedByHod) ||
        cleanVal(report.verifiedByName) ||
        adminSignOffFallback,
      approvedByQaHod:
        cleanVal(sheet.approvedByQaHod) ||
        cleanVal(report.approvedByName) ||
        adminSignOffFallback,
    };
  }

  const base = createDefaultProblemAnalysisSheet();
  if (!report) return base;

  const isClosed = report.status === 'Closed';
  const isRejected = report.status === 'Rejected';
  const adminFallbackName =
    isClosed || isRejected
      ? report.approvedByName || report.verifiedByName || report.closedBy || ''
      : '';
  const primaryPhoto =
    report.problemImageUrl ||
    report.problem_image_url ||
    report.cloudinary_url ||
    report.cloudinaryUrl ||
    report.image_url ||
    report.imageUrl ||
    report.problemImages?.[0] ||
    report.beforeImageUrl ||
    report.defectImageUrl ||
    null;
  const secondaryPhoto =
    report.problemImages?.[1] || report.afterImageUrl || null;
  return {
    ...base,
    problemDescription:
      breakdown?.problemDescription ||
      report.breakdown?.problem_description ||
      report.problemDescription ||
      '',
    dateOfOccurrence: breakdown?.breakdownDate || report.submissionDate || '',
    teamMembers: report.submittedBy ? `Maintenance: ${report.submittedBy}` : '',
    machineName:
      breakdown?.machineName ||
      report.machineName ||
      report.productName ||
      '',
    photoLeftUrl: primaryPhoto,
    photoRightUrl: secondaryPhoto,
    immediateActions: [
      {
        sno: report.temporaryCountermeasure ? '1' : '',
        action: report.temporaryCountermeasure || '',
        responsibility: report.responsiblePerson || report.submittedBy || '',
        date: report.submissionDate || breakdown?.breakdownDate || '',
      },
      { sno: '', action: '', responsibility: '', date: '' },
      { sno: '', action: '', responsibility: '', date: '' },
      { sno: '', action: '', responsibility: '', date: '' },
      { sno: '', action: '', responsibility: '', date: '' },
    ],
    fiveWhy: {
      occurrence: [
        report.why1 || '',
        report.why2 || '',
        report.why3 || '',
        report.why4 || '',
        report.finalRootCause || '',
      ],
      outflow: ['', '', '', '', ''],
    },
    capaActions: [
      {
        sno: report.permanentCountermeasure ? '1' : '',
        action: report.permanentCountermeasure || '',
        responsibility: report.responsiblePerson || report.submittedBy || '',
        date: report.targetCompletionDate || report.targetDate || '',
      },
      { sno: '', action: '', responsibility: '', date: '' },
      { sno: '', action: '', responsibility: '', date: '' },
      { sno: '', action: '', responsibility: '', date: '' },
      { sno: '', action: '', responsibility: '', date: '' },
      { sno: '', action: '', responsibility: '', date: '' },
    ],
    verificationCheckpoints: [
      {
        processDocument: 'PFD',
        description: report.inspectionControlPlan || '',
        targetDate: report.targetCompletionDate || '',
        status: isClosed ? 'CLOSED' : '',
      },
      {
        processDocument: 'PFMEA',
        description: '',
        targetDate: report.targetCompletionDate || '',
        status: isClosed ? 'CLOSED' : '',
      },
      {
        processDocument: 'PCS',
        description: report.processControlPlan || '',
        targetDate: report.targetCompletionDate || '',
        status: isClosed ? 'CLOSED' : '',
      },
      {
        processDocument: 'SOP/ WI',
        description: '',
        targetDate: report.targetCompletionDate || '',
        status: isClosed ? 'CLOSED' : '',
      },
      {
        processDocument: 'Standard Process Parameter Sheet',
        description: '',
        targetDate: report.targetCompletionDate || '',
        status: isClosed ? 'CLOSED' : '',
      },
      { processDocument: 'Others', description: '', targetDate: '', status: '' },
    ],
    horizontalDeployment: report.preventionPlan || '',
    overallStatus: isClosed ? 'CLOSED' : '',
    revisionRowCurrent: {
      revisionNo: report.engineerRemarks || '',
      revisionDetails: report.failureDetails || '',
      revisionDate: report.submissionDate || '',
      revisedBy: report.submittedBy || '',
      approvedBy: isClosed ? report.closedBy || 'Approved' : '',
    },
    preparedBy: report.submittedBy || '',
    verifiedByHod: report.verifiedByName || adminFallbackName,
    approvedByQaHod: report.approvedByName || adminFallbackName,
  };
};

export const exportProblemAnalysisSheetToExcel = (
  sheet,
  filename = 'Problem_Analysis_Sheet'
) => {
  const wb = XLSX.utils.book_new();
  const rows = [
    ['PROBLEM ANALYSIS SHEET', '', sheet.docNo],
    ['', '', sheet.revNo],
    ['', '', sheet.revDate],
    ['PROBLEM DESCRIPTION :-', sheet.problemDescription],
    ['DATE OF OCCURRENCE :-', sheet.dateOfOccurrence],
    ['TEAM MEMBERS :-', sheet.teamMembers],
    [],
    ['IMMEDIATE ACTION'],
    ['S.NO.', 'IMMEDIATE ACTION', 'RESPONSIBILITY', 'DATE'],
    ...sheet.immediateActions.map((r) => [
      r.sno,
      r.action,
      r.responsibility,
      r.date,
    ]),
    [],
    ['5-WHY ANALYSIS', '1', '2', '3', '4', '5'],
    ['OCCURRENCE', ...sheet.fiveWhy.occurrence],
    ['OUTFLOW', ...sheet.fiveWhy.outflow],
    [],
    ['CORRECTIVE AND PREVENTIVE ACTION'],
    ['S.NO.', 'CORRECTIVE AND PREVENTIVE ACTION', 'RESPONSIBILITY', 'DATE'],
    ...sheet.capaActions.map((r) => [r.sno, r.action, r.responsibility, r.date]),
    [],
    [
      'VERIFICATION / CHECK POINT (Implementation of countermeasures in process & documentation with data)',
    ],
    [
      'Process Documents',
      'Description / Standardization',
      'Target Date',
      'Status',
    ],
    ...sheet.verificationCheckpoints.map((r) => [
      r.processDocument,
      r.description,
      r.targetDate,
      r.status,
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Problem Analysis Sheet');
  XLSX.writeFile(wb, `${filename}.xlsx`);
};
