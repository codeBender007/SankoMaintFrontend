import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Save,
  Send,
  Lock,
  AlertTriangle,
  Printer,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useBreakdowns } from '../../context/BreakdownContext';
import { useNotifications } from '../../context/NotificationContext';
import StatusBadge from '../../components/common/StatusBadge';
import { RCA_STATUS_VARIANTS, createEmptyRcaDraft } from './rcaData';
import { createDefaultProblemAnalysisSheet } from './problemAnalysisSheetData';
import ProblemAnalysisSheet from './ProblemAnalysisSheet';

const RCAForm = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const breakdownIdParam = searchParams.get('breakdownId');
  const { user, hasPermission } = useAuth();
  const { notify } = useNotifications();
  const {
    breakdowns,
    rcaEligibleBreakdowns,
    getRcaByBreakdownId,
    getNextRcaId,
    saveRcaReport,
  } = useBreakdowns();

  const breakdown =
    breakdowns.find((b) => b.breakdownId === breakdownIdParam) ||
    rcaEligibleBreakdowns[0] ||
    null;

  const existingReport = breakdown
    ? getRcaByBreakdownId(breakdown.breakdownId)
    : null;

  const [formData, setFormData] = useState(() => {
    if (existingReport) {
      return {
        ...existingReport,
        problemAnalysisSheet:
          existingReport.problemAnalysisSheet ||
          createDefaultProblemAnalysisSheet(),
      };
    }
    if (breakdown) {
      return {
        ...createEmptyRcaDraft(
          breakdown,
          getNextRcaId(),
          user?.fullName || user?.name || ''
        ),
        problemAnalysisSheet: createDefaultProblemAnalysisSheet(),
      };
    }
    return null;
  });

  const [errorMsg, setErrorMsg] = useState('');

  if (!breakdown || !formData) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-8 text-center space-y-4">
        <p className="text-sm font-semibold text-[#64748b]">
          Breakdown record not found for RCA.
        </p>
        <button
          type="button"
          onClick={() => navigate('/breakdowns/rca')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0b57d0] text-white text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to RCA Management</span>
        </button>
      </div>
    );
  }

  const currentStatus = existingReport
    ? existingReport.status
    : formData.status || 'RCA Required';
  const isSubmittedOrClosed =
    currentStatus === 'Pending Admin Review' || currentStatus === 'Closed';
  const canEditRca =
    hasPermission('breakdowns.submit_rca') && !isSubmittedOrClosed;
  const isReadOnly = !canEditRca;

  const sheet =
    formData.problemAnalysisSheet || createDefaultProblemAnalysisSheet();

  const updateSheet = (nextSheet) => {
    setFormData((prev) => ({
      ...prev,
      problemAnalysisSheet: nextSheet,
    }));
  };

  const syncPayloadFromSheet = () => ({
    ...formData,
    problemDescription: sheet.problemDescription || formData.problemDescription,
    failureDetails:
      sheet.revisionRowCurrent?.revisionDetails ||
      formData.failureDetails ||
      sheet.problemDescription,
    why1: sheet.fiveWhy.occurrence[0] || formData.why1,
    why2: sheet.fiveWhy.occurrence[1] || formData.why2,
    why3: sheet.fiveWhy.occurrence[2] || formData.why3,
    why4: sheet.fiveWhy.occurrence[3] || formData.why4,
    finalRootCause:
      sheet.fiveWhy.occurrence[4] ||
      formData.finalRootCause ||
      sheet.fiveWhy.occurrence[0],
    temporaryCountermeasure:
      sheet.immediateActions[0]?.action || formData.temporaryCountermeasure,
    permanentCountermeasure:
      sheet.capaActions
        .map((c) => c.action)
        .filter(Boolean)
        .join('\n') || formData.permanentCountermeasure,
    responsiblePerson:
      sheet.immediateActions[0]?.responsibility || formData.responsiblePerson,
    targetCompletionDate:
      sheet.capaActions[0]?.date ||
      formData.targetCompletionDate ||
      sheet.dateOfOccurrence,
    inspectionControlPlan:
      sheet.verificationCheckpoints[0]?.description ||
      formData.inspectionControlPlan,
    processControlPlan:
      sheet.verificationCheckpoints[2]?.description ||
      formData.processControlPlan,
    preventionPlan: sheet.horizontalDeployment || formData.preventionPlan,
    engineerRemarks:
      sheet.revisionRowCurrent?.revisionNo || formData.engineerRemarks,
    problemAnalysisSheet: sheet,
  });

  const handleSaveDraft = () => {
    setErrorMsg('');
    const saved = saveRcaReport(syncPayloadFromSheet(), 'Draft');
    setFormData(saved);
    notify({
      type: 'info',
      title: 'RCA Draft Saved',
      message: `Draft saved successfully (${saved.rcaId}). You can continue editing before submission.`,
      route: '/breakdowns/rca',
    });
  };

  const handleSubmitRca = (e) => {
    e.preventDefault();
    if (!sheet.problemDescription.trim()) {
      setErrorMsg(
        'Please complete Problem Description before submitting the RCA sheet.'
      );
      return;
    }

    setErrorMsg('');
    const submitted = saveRcaReport(syncPayloadFromSheet(), 'Submit');
    setFormData(submitted);
    notify({
      type: 'success',
      title: 'RCA Report Submitted',
      message: `RCA Report ${submitted.rcaId} submitted for Admin review.`,
      roles: ['Engineer', 'Admin'],
      route: '/breakdowns/rca',
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/breakdowns/rca')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0b57d0] hover:text-[#0947ab] cursor-pointer w-fit"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to RCA Action Plans</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0b57d0] text-xs font-extrabold">
            {breakdown.breakdownId}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] text-[#334155] text-xs font-bold">
            {breakdown.machineId} — {breakdown.machineName}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0b57d0] text-xs font-extrabold">
            {formData.rcaId}
          </span>
          <StatusBadge
            status={currentStatus}
            variant={RCA_STATUS_VARIANTS[currentStatus] || 'blue'}
            showDot
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d6deeb] bg-white hover:bg-[#f8fafc] text-[#334155] text-xs font-bold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {errorMsg && (
        <div className="print:hidden p-4 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {isReadOnly && (
        <div className="print:hidden p-3.5 rounded-xl bg-[#f8fafc] border border-[#cbd5e1] text-[#334155] text-xs font-semibold flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#0b57d0] shrink-0" />
          <span>
            {isSubmittedOrClosed
              ? `This RCA report is ${currentStatus} and is locked in read-only mode.`
              : 'Read-only mode: You do not have permission to edit or submit this RCA.'}
          </span>
        </div>
      )}

      <form
        onSubmit={handleSubmitRca}
        className="bg-white border border-[#cbd5e1] shadow-xs overflow-hidden"
      >
        {/* Exact PROBLEM ANALYSIS SHEET */}
        <ProblemAnalysisSheet
          sheet={sheet}
          onChange={updateSheet}
          isReadOnly={isReadOnly}
        />

        {/* Form Footer Actions */}
        {!isReadOnly && (
          <div className="print:hidden px-5 sm:px-6 py-4 bg-[#f8fafc] border-t border-[#f1f5f9] flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-[11px] font-semibold text-[#64748b]">
              Save as draft to continue later, or submit the Problem Analysis
              Sheet for Admin review.
            </p>
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={handleSaveDraft}
                className="flex-1 sm:flex-none h-10 px-5 rounded-xl border border-[#d6deeb] bg-white hover:bg-[#f1f5f9] text-[#334155] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Save Draft</span>
              </button>
              <button
                type="submit"
                className="flex-1 sm:flex-none h-10 px-6 rounded-xl bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold shadow-[0_6px_16px_rgba(11,87,208,0.22)] inline-flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Submit RCA</span>
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
};

export default RCAForm;
