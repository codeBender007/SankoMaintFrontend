const toDateInputValue = (val) => {
  if (!val) return '';
  const trimmed = String(val).trim();
  if (!trimmed) return '';
  const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const dmyMatch = trimmed.match(/^(\d{2})[./-](\d{2})[./-](\d{4})$/);
  if (dmyMatch) return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  return '';
};

const getTodayIso = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const createDefaultMouldProblemAnalysisSheet = (breakdown = null) => ({
  docNo: 'Doc. No.- STD/QA/F13',
  revNo: 'Rev.No.- 01',
  revDate: 'Rev. Date- 18.09.2026',

  problemDescription: breakdown?.problemDescription || '',
  dateOfOccurrence: breakdown?.breakdownDate || getTodayIso(),
  teamMembers: '',
  mouldName:
    breakdown?.mouldLabel ||
    (breakdown?.partNo || breakdown?.mouldName
      ? `${breakdown?.partNo || ''} — ${breakdown?.mouldName || ''}`
      : ''),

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

export const buildMouldSheetFromRca = (rca, breakdown = null) => {
  const base = createDefaultMouldProblemAnalysisSheet(breakdown);
  if (!rca) return base;

  const foundAtUpper = String(rca.foundAt || 'INPROCESS')
    .trim()
    .toUpperCase();
  const foundAt = {
    INCOMING: foundAtUpper === 'INCOMING',
    FINAL: foundAtUpper === 'FINAL',
    OTHERS: foundAtUpper === 'OTHERS',
    INPROCESS: foundAtUpper === 'INPROCESS',
    CUSTOMER: foundAtUpper === 'CUSTOMER',
  };

  const immediateActions = base.immediateActions.map((blank, idx) => {
    const src = Array.isArray(rca.immediateActions)
      ? rca.immediateActions[idx]
      : null;
    if (!src) return blank;
    return {
      sno: String(src.s_no ?? idx + 1),
      action: src.immediate_action || '',
      responsibility: src.responsibility || '',
      date: src.action_date || '',
    };
  });

  const occ = ['', '', '', '', ''];
  const out = ['', '', '', '', ''];
  (Array.isArray(rca.whyAnalysis) ? rca.whyAnalysis : []).forEach((w) => {
    const idx = Number(w.why_level) - 1;
    if (idx >= 0 && idx < 5) {
      if (String(w.analysis_type || '').toUpperCase() === 'OUTFLOW') {
        out[idx] = w.reason_text || '';
      } else {
        occ[idx] = w.reason_text || '';
      }
    }
  });

  const capaActions = base.capaActions.map((blank, idx) => {
    const src = Array.isArray(rca.capaActions) ? rca.capaActions[idx] : null;
    if (!src) return blank;
    return {
      sno: String(src.s_no ?? idx + 1),
      action: src.capa_description || '',
      responsibility: src.responsibility || '',
      date: src.target_date || '',
    };
  });

  const verificationCheckpoints = base.verificationCheckpoints.map(
    (blank, idx) => {
      const src = Array.isArray(rca.documentChecks)
        ? rca.documentChecks[idx]
        : null;
      if (!src) return blank;
      return {
        processDocument: src.document_name || blank.processDocument,
        description: src.standardization_desc || '',
        targetDate: src.target_date || '',
        status: src.status || '',
      };
    }
  );

  const revs = Array.isArray(rca.revisions) ? rca.revisions : [];
  const latestRev = revs.length > 0 ? revs[revs.length - 1] : null;

  return {
    ...base,
    docNo: rca.docNo
      ? rca.docNo.startsWith('Doc.')
        ? rca.docNo
        : `Doc. No.- ${rca.docNo}`
      : base.docNo,
    revNo: rca.revNo
      ? rca.revNo.startsWith('Rev.')
        ? rca.revNo
        : `Rev.No.- ${rca.revNo}`
      : base.revNo,
    revDate: rca.revDate
      ? rca.revDate.startsWith('Rev.')
        ? rca.revDate
        : `Rev. Date- ${rca.revDate}`
      : base.revDate,
    problemDescription:
      breakdown?.problemDescription || rca.problemDescription || '',
    dateOfOccurrence:
      rca.dateOfOccurrence || breakdown?.breakdownDate || getTodayIso(),
    teamMembers: rca.teamMembers || '',
    mouldName: breakdown?.mouldLabel || rca.mouldLabel || base.mouldName || '',
    foundAt,
    photoLeftUrl: rca.problemImageUrl || null,
    photoRightUrl: null,
    immediateActions,
    fiveWhy: { occurrence: occ, outflow: out },
    capaActions,
    verificationCheckpoints,
    effectivenessCheck: {
      month1: rca.effectivenessMonth1 || '',
      month2: rca.effectivenessMonth2 || '',
      month3: rca.effectivenessMonth3 || '',
    },
    horizontalDeployment: rca.horizontalDeployment || '',
    overallStatus:
      rca.status === 'CLOSED'
        ? 'CLOSED'
        : rca.status === 'OPEN'
          ? 'OPEN'
          : '',
    revisionRowCurrent: latestRev
      ? {
          revisionNo: latestRev.revision_no || '',
          revisionDetails: latestRev.revision_details || '',
          revisionDate: latestRev.revision_date || '',
          revisedBy: latestRev.revised_by || '',
          approvedBy: latestRev.approved_by || '',
        }
      : base.revisionRowCurrent,
    preparedBy: rca.preparedByName || '',
    verifiedByHod: rca.verifiedByName || '',
    approvedByQaHod: rca.approvedByName || '',
  };
};

export const sheetToMouldRcaPayload = (
  sheet,
  mouldBreakdownId,
  overrideStatus = null
) => {
  const selectedFoundAt =
    ['INPROCESS', 'INCOMING', 'FINAL', 'CUSTOMER', 'OTHERS'].find(
      (k) => sheet?.foundAt?.[k]
    ) || 'INPROCESS';

  const whyAnalysis = [];
  (sheet?.fiveWhy?.occurrence || []).forEach((text, idx) => {
    if (String(text || '').trim()) {
      whyAnalysis.push({
        analysis_type: 'OCCURRENCE',
        why_level: idx + 1,
        reason_text: String(text).trim(),
      });
    }
  });
  (sheet?.fiveWhy?.outflow || []).forEach((text, idx) => {
    if (String(text || '').trim()) {
      whyAnalysis.push({
        analysis_type: 'OUTFLOW',
        why_level: idx + 1,
        reason_text: String(text).trim(),
      });
    }
  });

  const revisions = [];
  const curRev = sheet?.revisionRowCurrent;
  if (
    curRev &&
    String(curRev.revisionNo || '').trim() &&
    String(curRev.revisionDetails || '').trim()
  ) {
    revisions.push({
      revision_no: String(curRev.revisionNo).trim(),
      revision_details: String(curRev.revisionDetails).trim(),
      revision_date: toDateInputValue(curRev.revisionDate) || getTodayIso(),
      revised_by: String(curRev.revisedBy || '').trim() || null,
      approved_by: String(curRev.approvedBy || '').trim() || null,
    });
  }

  return {
    mould_breakdown_id: mouldBreakdownId,
    doc_no:
      String(sheet?.docNo || 'STD/QA/F13')
        .replace(/^Doc\.\s*No\.-\s*/i, '')
        .trim() || 'STD/QA/F13',
    rev_no:
      String(sheet?.revNo || '01')
        .replace(/^Rev\.?\s*No\.-\s*/i, '')
        .trim() || '01',
    rev_date:
      toDateInputValue(
        String(sheet?.revDate || '').replace(/^Rev\.\s*Date-\s*/i, '')
      ) || null,
    problem_description: String(sheet?.problemDescription || '').trim(),
    date_of_occurrence:
      toDateInputValue(sheet?.dateOfOccurrence) || getTodayIso(),
    found_at: selectedFoundAt,
    found_at_other: null,
    team_members: String(sheet?.teamMembers || '').trim() || null,
    effectiveness_month_1:
      String(sheet?.effectivenessCheck?.month1 || '').trim() || null,
    effectiveness_month_2:
      String(sheet?.effectivenessCheck?.month2 || '').trim() || null,
    effectiveness_month_3:
      String(sheet?.effectivenessCheck?.month3 || '').trim() || null,
    horizontal_deployment:
      String(sheet?.horizontalDeployment || '').trim() || null,
    ...(overrideStatus ? { status: overrideStatus } : {}),
    immediate_actions: (sheet?.immediateActions || [])
      .filter((r) => String(r?.action || '').trim())
      .map((r, idx) => ({
        s_no: idx + 1,
        immediate_action: String(r.action).trim(),
        responsibility: String(r.responsibility || '').trim() || null,
        action_date: toDateInputValue(r.date) || null,
      })),
    why_analysis: whyAnalysis,
    capa_actions: (sheet?.capaActions || [])
      .filter((r) => String(r?.action || '').trim())
      .map((r, idx) => ({
        s_no: idx + 1,
        capa_description: String(r.action).trim(),
        responsibility: String(r.responsibility || '').trim() || null,
        target_date: toDateInputValue(r.date) || null,
      })),
    document_checks: (sheet?.verificationCheckpoints || [])
      .filter(
        (d) =>
          String(d?.processDocument || '').trim() &&
          (String(d?.description || '').trim() ||
            String(d?.targetDate || '').trim() ||
            String(d?.status || '').trim())
      )
      .map((d) => {
        const st = String(d.status || '').trim().toUpperCase();
        return {
          document_name: String(d.processDocument).trim(),
          standardization_desc: String(d.description || '').trim() || null,
          target_date: toDateInputValue(d.targetDate) || null,
          status: st === 'CLOSE' || st === 'CLOSED' ? 'CLOSED' : 'OPEN',
        };
      }),
    revisions,
  };
};
