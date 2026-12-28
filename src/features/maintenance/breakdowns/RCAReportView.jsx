import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Printer,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Loader2,
  BadgeCheck,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useBreakdowns } from '../../../context/BreakdownContext';
import { useNotifications } from '../../../context/NotificationContext';
import { extractRcaApiError } from './rcaService';
import StatusBadge from '../../../components/common/StatusBadge';
import { RCA_STATUS_VARIANTS } from './rcaData';
import { buildProblemAnalysisSheetFromReport } from './problemAnalysisSheetData';
import ProblemAnalysisSheet from './ProblemAnalysisSheet';

const resolveCurrentAdminName = (user) =>
  String(
    user?.full_name ||
      user?.fullName ||
      user?.name ||
      user?.username ||
      user?.email ||
      'Admin'
  ).trim();

const applyAdminSignOffToReport = (rca, fallbackVerifiedBy, fallbackApprovedBy) => {
  if (!rca) return rca;
  const resolvedVerified = rca.verifiedByName || fallbackVerifiedBy || '';
  const resolvedApproved = rca.approvedByName || fallbackApprovedBy || '';
  return {
    ...rca,
    verifiedByName: resolvedVerified,
    approvedByName: resolvedApproved,
    problemAnalysisSheet: rca.problemAnalysisSheet
      ? {
          ...rca.problemAnalysisSheet,
          verifiedByHod:
            rca.problemAnalysisSheet.verifiedByHod || resolvedVerified,
          approvedByQaHod:
            rca.problemAnalysisSheet.approvedByQaHod || resolvedApproved,
        }
      : rca.problemAnalysisSheet,
  };
};

const RCAReportView = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rcaIdParam = searchParams.get('rcaId');
  const breakdownIdParam = searchParams.get('breakdownId');

  const { user, hasPermission } = useAuth();
  const {
    breakdowns,
    rcaReports,
    fetchRcaById,
    fetchRcaByBreakdown,
    verifyRca,
    approveAndCloseRca,
    rejectRca,
  } = useBreakdowns();
  const { notify } = useNotifications();

  const cachedReport = rcaIdParam
    ? rcaReports.find((r) => r.rcaId === rcaIdParam) || null
    : breakdownIdParam
      ? rcaReports.find((r) => r.breakdownId === breakdownIdParam) || null
      : null;

  const [detailReport, setDetailReport] = useState(cachedReport);
  const [isLoading, setIsLoading] = useState(
    Boolean(rcaIdParam || breakdownIdParam)
  );
  const [loadError, setLoadError] = useState('');

  const [adminRemarks, setAdminRemarks] = useState(
    cachedReport?.adminRemarks || ''
  );
  const [verifiedByName, setVerifiedByName] = useState(
    cachedReport?.verifiedByName || ''
  );
  const [approvedByName, setApprovedByName] = useState(
    cachedReport?.approvedByName || ''
  );

  const [justApproved, setJustApproved] = useState(false);
  const [justRejected, setJustRejected] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (!rcaIdParam && !breakdownIdParam) {
      return undefined;
    }

    let isMounted = true;
    const loadDetail = async () => {
      setIsLoading(true);
      setLoadError('');
      try {
        const fetched = rcaIdParam
          ? await fetchRcaById(rcaIdParam)
          : await fetchRcaByBreakdown(breakdownIdParam);
        if (!isMounted) return;
        setDetailReport(fetched);
        if (fetched) {
          setAdminRemarks((prev) => prev || fetched.adminRemarks || '');
          setVerifiedByName(fetched.verifiedByName || '');
          setApprovedByName(fetched.approvedByName || '');
        }
      } catch (err) {
        if (!isMounted) return;
        if (err?.statusCode === 404) {
          setDetailReport(null);
        } else {
          setLoadError(
            extractRcaApiError(err, 'Failed to load RCA report from server.')
          );
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    loadDetail();

    return () => {
      isMounted = false;
    };
  }, [rcaIdParam, breakdownIdParam, fetchRcaById, fetchRcaByBreakdown]);

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-8 text-center space-y-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#0c1bd6] mx-auto" />
        <p className="text-sm font-semibold text-[#64748b]">
          Loading RCA report details from server...
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-8 text-center space-y-4">
        <p className="text-sm font-bold text-[#b91c1c]">{loadError}</p>
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/breakdowns/rca')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#d6deeb] text-[#334155] text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to RCA Reports Register</span>
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0c1bd6] text-white text-xs font-bold cursor-pointer"
          >
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  const matchedReport = detailReport || cachedReport;
  const isUnsubmittedOrMissing =
    !matchedReport || matchedReport.status === 'Draft';
  const report = isUnsubmittedOrMissing ? null : matchedReport;
  const breakdown = report
    ? breakdowns.find((b) => b.breakdownId === report.breakdownId) || null
    : null;

  if (!report) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-8 text-center space-y-4">
        <p className="text-sm font-bold text-[#0f172a]">
          Pending Engineer RCA submission
        </p>
        <p className="text-xs font-medium text-[#64748b]">
          No submitted Problem Analysis Sheet is available for Admin review yet.
        </p>
        <button
          type="button"
          onClick={() => navigate('/breakdowns/rca')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0c1bd6] text-white text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to RCA Reports Register</span>
        </button>
      </div>
    );
  }

  const isClosed = report.status === 'Closed';
  const isRejected = report.status === 'Rejected';
  const canVerify =
    !isClosed &&
    (hasPermission('breakdowns.close') ||
      hasPermission('breakdowns.submit_rca') ||
      hasPermission('inspections.admin_approve') ||
      hasPermission('inspections.engineer_review'));
  const canAdminApprove =
    hasPermission('breakdowns.close') && !isClosed && !isRejected;

  const reportSheet = buildProblemAnalysisSheetFromReport(report, breakdown);
  const reportMachineName =
    breakdown?.machineName || report.machineName || report.productName || '';
  const reportProblemDescription =
    breakdown?.problemDescription ||
    report.breakdown?.problem_description ||
    report.problemDescription ||
    reportSheet.problemDescription ||
    '';

  const handleVerifySignOff = async (stage) => {
    if (!canVerify || isVerifying || isApproving) return;
    setIsVerifying(true);
    setActionError('');
    setVerifyFeedback('');
    try {
      const currentActor = user?.fullName || user?.name || 'Admin';
      const payload = { stage };
      if (stage === 'verify' || stage === 'both') {
        payload.verified_by_name = verifiedByName.trim() || currentActor;
      }
      if (stage === 'approve' || stage === 'both') {
        payload.approved_by_name = approvedByName.trim() || currentActor;
      }
      const res = await verifyRca(report.rcaId, payload);
      if (res?.rca) {
        setDetailReport(res.rca);
        setVerifiedByName(res.rca.verifiedByName || '');
        setApprovedByName(res.rca.approvedByName || '');
      }
      setVerifyFeedback(res?.message || 'RCA sign-off updated.');
      notify({
        type: 'info',
        title: 'RCA Sign-Off Updated',
        message: res?.message || `RCA ${report.rcaId} verified/approved.`,
        roles: ['Admin', 'Engineer'],
        route: '/breakdowns/rca',
      });
    } catch (err) {
      setActionError(
        extractRcaApiError(err, 'Failed to record RCA verification/approval.')
      );
    } finally {
      setIsVerifying(false);
    }
  };

  const handleApproveClose = async () => {
    if (!canAdminApprove || isApproving || isVerifying || isRejecting) return;
    setIsApproving(true);
    setActionError('');
    setVerifyFeedback('');
    try {
      const currentAdminName = resolveCurrentAdminName(user);
      const finalVerifiedBy = verifiedByName.trim() || currentAdminName;
      const finalApprovedBy = approvedByName.trim() || currentAdminName;

      const res = await approveAndCloseRca(report.rcaId, {
        adminRemarks,
        verifiedByName: finalVerifiedBy,
        approvedByName: finalApprovedBy,
      });
      if (res?.rca) {
        const synced = applyAdminSignOffToReport(
          res.rca,
          finalVerifiedBy,
          finalApprovedBy
        );
        setDetailReport(synced);
        setVerifiedByName(synced.verifiedByName || finalVerifiedBy);
        setApprovedByName(synced.approvedByName || finalApprovedBy);
      } else {
        setVerifiedByName(finalVerifiedBy);
        setApprovedByName(finalApprovedBy);
      }
      setJustRejected(false);
      setJustApproved(true);
      notify({
        type: 'success',
        title: 'RCA Approved & Closed',
        message:
          res?.message ||
          `RCA Report ${report.rcaId} approved and closed. Breakdown ${report.breakdownId} is now ready for Production Engineer final sign-off.`,
        roles: ['Admin', 'Engineer', 'Production Engineer'],
        route: '/breakdowns',
      });
    } catch (err) {
      setActionError(
        extractRcaApiError(
          err,
          'Failed to approve and close RCA and breakdown via server.'
        )
      );
    } finally {
      setIsApproving(false);
    }
  };

  const handleRejectRca = async () => {
    if (!canAdminApprove || isRejecting || isApproving || isVerifying) return;
    setIsRejecting(true);
    setActionError('');
    setVerifyFeedback('');
    try {
      const currentAdminName = resolveCurrentAdminName(user);
      const finalVerifiedBy = verifiedByName.trim() || currentAdminName;
      const finalApprovedBy = approvedByName.trim() || currentAdminName;

      const res = await rejectRca(report.rcaId, {
        adminRemarks,
        verifiedByName: finalVerifiedBy,
        approvedByName: finalApprovedBy,
      });
      if (res?.rca) {
        const synced = applyAdminSignOffToReport(
          res.rca,
          finalVerifiedBy,
          finalApprovedBy
        );
        setDetailReport(synced);
        setVerifiedByName(synced.verifiedByName || finalVerifiedBy);
        setApprovedByName(synced.approvedByName || finalApprovedBy);
      } else {
        setVerifiedByName(finalVerifiedBy);
        setApprovedByName(finalApprovedBy);
      }
      setJustApproved(false);
      setJustRejected(true);
      notify({
        type: 'warning',
        title: 'RCA Rejected',
        message:
          res?.message ||
          `RCA Report ${report.rcaId} has been rejected by Admin.`,
        roles: ['Admin', 'Engineer'],
        route: '/breakdowns/rca',
      });
    } catch (err) {
      setActionError(
        extractRcaApiError(
          err,
          'Failed to reject RCA via server (backend /api/rca/{id}/reject endpoint may not be implemented yet).'
        )
      );
    } finally {
      setIsRejecting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar (hidden when printing) */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/breakdowns/rca')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0c1bd6] hover:text-[#0915ad] cursor-pointer w-fit"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to RCA Reports Register</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0c1bd6] text-xs font-extrabold">
            {report.rcaId}
          </span>
          <StatusBadge
            status={report.status}
            variant={RCA_STATUS_VARIANTS[report.status] || 'blue'}
            showDot
          />
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold transition-all cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Approval Confirmation Banner */}
      {justApproved && (
        <div className="print:hidden p-4 rounded-xl bg-[#e8f8ef] border border-[#bbf7d0] text-[#15803d] text-xs font-bold flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            RCA Report {report.rcaId} has been formally approved and closed.
            Breakdown {report.breakdownId} is now ready for Production Engineer
            final sign-off.
          </span>
        </div>
      )}

      {/* Rejection Confirmation Banner */}
      {justRejected && (
        <div className="print:hidden p-4 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold flex items-center gap-2.5">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>
            RCA Report {report.rcaId} has been marked as Rejected.
          </span>
        </div>
      )}

      {/* Exact PROBLEM ANALYSIS SHEET (Read-Only for Admin View Report) */}
      <div className="bg-white border border-[#cbd5e1] shadow-xs overflow-hidden">
        <ProblemAnalysisSheet
          sheet={reportSheet}
          machineName={reportMachineName}
          breakdownProblemDescription={reportProblemDescription}
          isReadOnly
        />
      </div>

      {/* Admin Review & Approval */}
      <section className="print:hidden bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-5 sm:p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-[#f1f5f9] pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#0c1bd6]" />
            <h3 className="text-base font-extrabold text-[#0f172a]">
              Admin Review &amp; Approval
            </h3>
          </div>
          <StatusBadge
            status={report.status}
            variant={RCA_STATUS_VARIANTS[report.status] || 'blue'}
            showDot
          />
        </div>

        {isClosed ? (
          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-[#e8f8ef] border border-[#bbf7d0] grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                  Approval Status
                </p>
                <div className="mt-1">
                  <StatusBadge
                    status="Closed"
                    variant={RCA_STATUS_VARIANTS.Closed || 'green'}
                    showDot
                  />
                </div>
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                  Approved &amp; Closed By
                </p>
                <p className="text-sm font-bold mt-1 text-[#0f172a]">
                  {report.closedBy || '—'}
                </p>
              </div>

              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
                  Closure Date &amp; Time
                </p>
                <p className="text-sm font-bold mt-1 text-[#0f172a]">
                  {report.closedAt || '—'}
                </p>
              </div>
            </div>
            <div>
              <p className="font-bold text-[#334155] mb-1">
                Admin Review Remarks
              </p>
              <p className="p-3.5 rounded-xl bg-[#f8fafc] border border-[#edf1f7] text-[#334155] leading-relaxed">
                {report.adminRemarks || 'No admin remarks provided.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {/* HOD Verification & QA Approval Sign-Off (PATCH /api/rca/{id}/verify) */}
            {canVerify && (
              <div className="p-4 rounded-xl bg-[#f8fafc] border border-[#edf1f7] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="verifiedByName"
                      className="block font-bold text-[#334155] mb-1"
                    >
                      Verified By (Prod. / Maintenance HOD)
                    </label>
                    <input
                      id="verifiedByName"
                      type="text"
                      value={verifiedByName}
                      onChange={(e) => setVerifiedByName(e.target.value)}
                      placeholder="Enter HOD verifier name"
                      className="w-full h-9 px-3 bg-white border border-[#d6deeb] rounded-xl text-[#0f172a] font-semibold focus:outline-none focus:border-[#0c1bd6]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="approvedByName"
                      className="block font-bold text-[#334155] mb-1"
                    >
                      Approved By (QA HOD)
                    </label>
                    <input
                      id="approvedByName"
                      type="text"
                      value={approvedByName}
                      onChange={(e) => setApprovedByName(e.target.value)}
                      placeholder="Enter QA HOD approver name"
                      className="w-full h-9 px-3 bg-white border border-[#d6deeb] rounded-xl text-[#0f172a] font-semibold focus:outline-none focus:border-[#0c1bd6]"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold text-[#64748b] space-x-3">
                    <span>
                      HOD Verification:{' '}
                      <strong className="text-[#0f172a]">
                        {report.verifiedByName || 'Pending'}
                      </strong>
                    </span>
                    <span>
                      QA Approval:{' '}
                      <strong className="text-[#0f172a]">
                        {report.approvedByName || 'Pending'}
                      </strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isVerifying || isApproving}
                      onClick={() => handleVerifySignOff('verify')}
                      className="h-9 px-3.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {isVerifying ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <BadgeCheck className="w-3.5 h-3.5" />
                      )}
                      <span>Verify (HOD)</span>
                    </button>
                    <button
                      type="button"
                      disabled={isVerifying || isApproving}
                      onClick={() => handleVerifySignOff('approve')}
                      className="h-9 px-3.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {isVerifying ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <BadgeCheck className="w-3.5 h-3.5" />
                      )}
                      <span>Approve (QA)</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {verifyFeedback && (
              <div className="p-3 rounded-xl bg-[#e8f8ef] border border-[#bbf7d0] text-[#15803d] text-xs font-bold">
                {verifyFeedback}
              </div>
            )}

            <div>
              <label
                htmlFor="adminRemarks"
                className="block font-bold text-[#334155] mb-1.5"
              >
                Admin Review Remarks
              </label>
              <textarea
                id="adminRemarks"
                rows={3}
                disabled={!canAdminApprove}
                value={adminRemarks}
                onChange={(e) => setAdminRemarks(e.target.value)}
                placeholder="Enter verification comments, CAPA audit notes, or closure remarks..."
                className="w-full p-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-[#0f172a] disabled:opacity-60 focus:outline-none focus:border-[#0c1bd6]"
              />
            </div>

            {actionError && (
              <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold">
                {actionError}
              </div>
            )}

            {canAdminApprove ? (
              <div className="flex flex-wrap items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={isRejecting || isApproving || isVerifying}
                  onClick={handleRejectRca}
                  className="h-10 px-5 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-bold shadow-[0_6px_16px_rgba(220,38,38,0.2)] inline-flex items-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                >
                  {isRejecting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <XCircle className="w-4 h-4" />
                  )}
                  <span>{isRejecting ? 'Rejecting...' : 'Reject RCA'}</span>
                </button>
                <button
                  type="button"
                  disabled={isApproving || isVerifying || isRejecting}
                  onClick={handleApproveClose}
                  className="h-10 px-6 rounded-xl bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold shadow-[0_6px_16px_rgba(21,128,61,0.22)] inline-flex items-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                >
                  {isApproving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>
                    {isApproving ? 'Closing RCA...' : 'Approve & Close RCA'}
                  </span>
                </button>
              </div>
            ) : (
              <p className="text-xs font-semibold text-[#64748b]">
                {isRejected
                  ? 'This RCA report has been rejected.'
                  : 'Only an Administrator can approve, reject, or close submitted RCA reports.'}
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

export default RCAReportView;
