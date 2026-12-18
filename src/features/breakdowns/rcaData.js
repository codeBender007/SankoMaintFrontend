// RCA / Problem Analysis Sheet status constants and empty draft initializer

export const RCA_STATUSES = [
  'RCA Required',
  'Draft',
  'Pending Admin Review',
  'Open',
  'Closed',
];

export const RCA_STATUS_VARIANTS = {
  'RCA Required': 'red',
  Draft: 'slate',
  'Pending Admin Review': 'orange',
  Open: 'blue',
  Closed: 'green',
};

export const createEmptyRcaDraft = (breakdown, rcaId = '', engineerName = '') => ({
  rcaId,
  breakdownId: breakdown.breakdownId,
  productName: breakdown.machineName || '',
  status: 'RCA Required',
  submittedBy: engineerName || '',
  submissionDate: '',
  targetDate: '',
  problemDescription: '',
  breakdownCategory: '',
  failureDetails: '',
  defectImageName: '',
  defectImageUrl: null,
  why1: '',
  why2: '',
  why3: '',
  why4: '',
  finalRootCause: '',
  temporaryCountermeasure: '',
  permanentCountermeasure: '',
  responsiblePerson: '',
  targetCompletionDate: '',
  inspectionControlPlan: '',
  processControlPlan: '',
  preventionPlan: '',
  beforeImageName: '',
  beforeImageUrl: null,
  afterImageName: '',
  afterImageUrl: null,
  preventionImageName: '',
  preventionImageUrl: null,
  engineerRemarks: '',
  adminRemarks: '',
  closedBy: '',
  closedAt: '',
});
