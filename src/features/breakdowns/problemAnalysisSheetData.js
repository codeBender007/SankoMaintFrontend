import * as XLSX from 'xlsx';

export const PROBLEM_ANALYSIS_STORAGE_KEY = 'sanko_gosei_problem_analysis_sheets_v1';

export const createDefaultProblemAnalysisSheet = () => ({
  docNo: 'Doc. No - STD/QA/F13',
  revNo: 'Rev No - 01',
  revDate: 'Rev. Date- 18.09.2026',

  problemDescription:
    'IMM-07 - Toshiba 850 Ton injection moulding machine. During start-up on 19.10.2026, die-height movement was unavailable. HMI recorded Injection Servo Error and INJ & 6C External Contactor Tripped.',
  dateOfOccurrence: '19.10.2026',
  teamMembers:
    'Maintenance: Prakash; Production / QA representatives to be nominated for verification.',

  foundAt: {
    INCOMING: false,
    FINAL: false,
    OTHERS: false,
    INPROCESS: true,
    CUSTOMER: false,
  },

  photoLeftUrl: null,
  photoRightUrl: null,

  immediateActions: [
    {
      sno: '1',
      action:
        '6C overload relay reset and Toshiba SU481A-B servo power module replaced. Machine restored to working condition. Old module later bench-tested',
      responsibility: 'Maintenance - Prakash',
      date: '19.10.2026',
    },
    { sno: '', action: '', responsibility: '', date: '' },
    { sno: '', action: '', responsibility: '', date: '' },
    { sno: '', action: '', responsibility: '', date: '' },
    { sno: '', action: '', responsibility: '', date: '' },
  ],

  fiveWhy: {
    occurrence: [
      'Machine start-up did not complete, die-height movement was unavailable.',
      'HMI recorded INJECTION SERVO ERROR OCCURS.',
      'HMI also recorded INJ & 6C EXTERNAL CONTACTOR TRIPPED; inspection confirmed the 6C overload relay had tripped.',
      'The initiating reason for the overload relay trip is not established. Old SU481A-B module bench test was OK; motor winding / insulation tests were OK.',
      'Root cause NOT CONFIRMED. Verify overload relay setting / trip class, actual servo circuit current, contactor condition, wiring and transient supply at the time of trip.',
    ],
    outflow: [
      'The event caused machine downtime; product/customer escape has not been reported in the supplied breakdown information.',
      'The available evidence is machine alarm history only; production status and parts made during the event window are not provided.',
      'WIP, finished-part identification, inspection and rejection records for the affected period have not yet been reviewed.',
      'Dispatch / customer traceability for the affected period has not been confirmed.',
      'Outflow conclusion pending. Production and QA must verify WIP, inspection, rejection and dispatch records before closing this analysis.',
    ],
  },

  capaActions: [
    {
      sno: '1',
      action:
        'Retrieve 6C overload relay make/model, rated range, set current and trip indication. Verify setting against the protected circuit / OEM electrical drawing; do not change setting without engineering approval.',
      responsibility: 'Maintenance / Electrical',
      date: 'TBD',
    },
    {
      sno: '2',
      action:
        'Measure and record all three phase currents in the injection servo circuit during start-up and stable operation; compare with OEM / equipment rated data and investigate imbalance or abnormal current.',
      responsibility: 'Maintenance / Electrical',
      date: 'TBD',
    },
    {
      sno: '3',
      action:
        'Inspect 6C contactor and overload relay terminals, contact condition, coil voltage, auxiliary feedback, wiring tightness and signs of overheating. Record measured results.',
      responsibility: 'Maintenance / Electrical',
      date: 'TBD',
    },
    {
      sno: '4',
      action:
        'Review servo power circuit, module input terminals, protective devices and event/alarm history. Check for transient voltage drop at the module during start-up; record evidence.',
      responsibility: 'Maintenance / Electrical',
      date: 'TBD',
    },
    {
      sno: '5',
      action:
        'After the initiating cause is confirmed and corrected, monitor repeated start-ups / production cycles; update IMM electrical PM checklist and deploy checks to similar Toshiba machines as applicable.',
      responsibility: 'Maintenance / Production',
      date: 'TBD',
    },
    { sno: '', action: '', responsibility: '', date: '' },
    { sno: '', action: '', responsibility: '', date: '' },
  ],

  verificationCheckpoints: [
    {
      processDocument: 'PFD',
      description:
        'Review only if investigation identifies a process-flow / machine availability control change.',
      targetDate: 'TBD',
      status: 'OPEN',
    },
    {
      processDocument: 'PFMEA',
      description:
        'Review servo / overload trip failure mode, causes and controls after technical root cause is verified.',
      targetDate: 'TBD',
      status: 'OPEN',
    },
    {
      processDocument: 'PCS',
      description:
        'Review start-up monitoring / electrical protection control points if required by findings.',
      targetDate: 'TBD',
      status: 'OPEN',
    },
    {
      processDocument: 'SOP / WI',
      description:
        'Review or revise electrical troubleshooting and safe reset / restart work instruction as required.',
      targetDate: 'TBD',
      status: 'OPEN',
    },
    {
      processDocument: 'Standard Process Parameter Sheet',
      description:
        'No process parameter change established from current evidence; revise only if OEM-approved setting change is justified.',
      targetDate: 'TBD',
      status: 'OPEN',
    },
    { processDocument: '', description: '', targetDate: '', status: '' },
    { processDocument: '', description: '', targetDate: '', status: '' },
  ],

  effectivenessCheck: {
    month1: '',
    month2: '',
    month3: '',
  },

  horizontalDeployment:
    'Horizontal Deployment – After root cause confirmation, check similar Toshiba machines for same relay / servo circuit configuration and record findings.',

  overallStatus: 'OPEN',

  revisionRowYellow: {
    revisionNo: '01',
    revisionDetails:
      'Verified by Production Head/ Maintenance HOD & Approved by Quality head check point added',
    revisionDate: '18.09.2026',
    revisedBy: 'Anand',
    approvedBy: 'Ankur',
  },

  revisionRowCurrent: {
    revisionNo:
      'RCA status: Investigation in progress. Confirmed event = 6C overload relay tripped. Initiating cause is not yet proven.',
    revisionDetails:
      'Evidence: HMI alarm photo; SU481A-B nameplate photo; old module bench test reported OK; motor winding / insulation reported OK; incoming supply reported 220 VAC phase-to-phase.',
    revisionDate: '19.10.2026',
    revisedBy: 'Maintenance',
    approvedBy: 'Pending',
  },

  preparedBy: 'Prepared By -',
  verifiedByHod: 'Verified By Prod. HOD / Maintenance HOD -',
  approvedByQaHod: 'Approved by QA HOD -',
});


export const buildProblemAnalysisSheetFromReport = (report, breakdown = null) => {
  if (report?.problemAnalysisSheet) {
    return report.problemAnalysisSheet;
  }

  const base = createDefaultProblemAnalysisSheet();
  if (!report) return base;

  const isClosed = report.status === 'Closed';
  return {
    ...base,
    problemDescription:
      report.problemDescription ||
      breakdown?.problemDescription ||
      base.problemDescription,
    dateOfOccurrence:
      breakdown?.breakdownDate ||
      report.submissionDate ||
      base.dateOfOccurrence,
    teamMembers: report.submittedBy
      ? `Maintenance: ${report.submittedBy}; Production / QA representatives nominated for verification.`
      : base.teamMembers,
    photoLeftUrl: report.beforeImageUrl || report.defectImageUrl || null,
    photoRightUrl: report.afterImageUrl || null,
    immediateActions: [
      {
        sno: '1',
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
      outflow: base.fiveWhy.outflow,
    },
    capaActions: [
      {
        sno: '1',
        action: report.permanentCountermeasure || '',
        responsibility: report.responsiblePerson || report.submittedBy || '',
        date: report.targetCompletionDate || report.targetDate || 'TBD',
      },
      { sno: '', action: '', responsibility: '', date: '' },
      { sno: '', action: '', responsibility: '', date: '' },
      { sno: '', action: '', responsibility: '', date: '' },
      { sno: '', action: '', responsibility: '', date: '' },
      { sno: '', action: '', responsibility: '', date: '' },
      { sno: '', action: '', responsibility: '', date: '' },
    ],
    verificationCheckpoints: [
      {
        processDocument: 'PFD',
        description:
          report.inspectionControlPlan ||
          base.verificationCheckpoints[0].description,
        targetDate: report.targetCompletionDate || 'TBD',
        status: isClosed ? 'CLOSED' : 'OPEN',
      },
      {
        processDocument: 'PFMEA',
        description: base.verificationCheckpoints[1].description,
        targetDate: report.targetCompletionDate || 'TBD',
        status: isClosed ? 'CLOSED' : 'OPEN',
      },
      {
        processDocument: 'PCS',
        description:
          report.processControlPlan ||
          base.verificationCheckpoints[2].description,
        targetDate: report.targetCompletionDate || 'TBD',
        status: isClosed ? 'CLOSED' : 'OPEN',
      },
      {
        processDocument: 'SOP / WI',
        description: base.verificationCheckpoints[3].description,
        targetDate: report.targetCompletionDate || 'TBD',
        status: isClosed ? 'CLOSED' : 'OPEN',
      },
      {
        processDocument: 'Standard Process Parameter Sheet',
        description: base.verificationCheckpoints[4].description,
        targetDate: report.targetCompletionDate || 'TBD',
        status: isClosed ? 'CLOSED' : 'OPEN',
      },
      { processDocument: '', description: '', targetDate: '', status: '' },
      { processDocument: '', description: '', targetDate: '', status: '' },
    ],
    horizontalDeployment: report.preventionPlan || base.horizontalDeployment,
    overallStatus: isClosed ? 'CLOSED' : 'OPEN',
    revisionRowCurrent: {
      revisionNo: report.engineerRemarks || base.revisionRowCurrent.revisionNo,
      revisionDetails:
        report.failureDetails || base.revisionRowCurrent.revisionDetails,
      revisionDate:
        report.submissionDate || base.revisionRowCurrent.revisionDate,
      revisedBy: report.submittedBy || base.revisionRowCurrent.revisedBy,
      approvedBy: isClosed
        ? report.closedBy || 'Approved'
        : base.revisionRowCurrent.approvedBy,
    },
    preparedBy: report.submittedBy
      ? `Prepared By - ${report.submittedBy}`
      : base.preparedBy,
    approvedByQaHod:
      isClosed && report.closedBy
        ? `Approved by QA HOD - ${report.closedBy}`
        : base.approvedByQaHod,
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
