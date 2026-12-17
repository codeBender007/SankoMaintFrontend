import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Printer,
  CheckCircle2,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useBreakdowns } from '../../context/BreakdownContext';
import { useNotifications } from '../../context/NotificationContext';
import { extractBreakdownApiError } from './breakdownService';
import StatusBadge from '../../components/common/StatusBadge';
import { RCA_STATUS_VARIANTS } from './rcaData';
import { buildProblemAnalysisSheetFromReport } from './problemAnalysisSheetData';
import ProblemAnalysisSheet from './ProblemAnalysisSheet';

const RCAReportView = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rcaIdParam = searchParams.get('rcaId');
  const breakdownIdParam = searchParams.get('breakdownId');

  const { user, hasPermission } = useAuth();
  const { breakdowns, rcaReports, approveAndCloseRca } = useBreakdowns();
  const { notify } = useNotifications();

  const matchedReport = rcaIdParam
    ? rcaReports.find((r) => r.rcaId === rcaIdParam) || null
    : breakdownIdParam
      ? rcaReports.find((r) => r.breakdownId === breakdownIdParam) || null
      : null;

  const isUnsubmittedOrMissing =
    !matchedReport || matchedReport.status === 'Draft';
  const report = isUnsubmittedOrMissing ? null : matchedReport;
  const breakdown = report
    ? breakdowns.find((b) => b.breakdownId === report.breakdownId) || null
    : null;

  const [adminRemarks, setAdminRemarks] = useState(report?.adminRemarks || '');
  const [justApproved, setJustApproved] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [approveError, setApproveError] = useState('');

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
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0b57d0] text-white text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to RCA Reports Register</span>
        </button>
      </div>
    );
  }

  const isClosed = report.status === 'Closed';
  const canAdminApprove =
    hasPermission('breakdowns.close') && report.status === 'Pending Admin Review';

  const reportSheet = buildProblemAnalysisSheetFromReport(report, breakdown);

  const handleApproveClose = async () => {
    if (!canAdminApprove || isApproving) return;
    setIsApproving(true);
    setApproveError('');
    try {
      const approved = await approveAndCloseRca(
        report.rcaId,
        adminRemarks,
        `${user?.name || 'Admin'} (Admin)`
      );
      if (approved) {
        setJustApproved(true);
        notify({
          type: 'success',
          title: 'RCA Approved & Closed',
          message: `RCA Report ${report.rcaId} for ${report.breakdownId} approved. Production Engineer final sign-off is now unlocked.`,
          roles: ['Admin', 'Engineer', 'Production Engineer'],
          route: '/breakdowns',
        });
      }
    } catch (err) {
      setApproveError(
        extractBreakdownApiError(err, 'Failed to approve and close breakdown via server.')
      );
    } finally {
      setIsApproving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Action Bar (hidden when printing) */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/breakdowns/rca')}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0b57d0] hover:text-[#0947ab] cursor-pointer w-fit"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to RCA Reports Register</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0b57d0] text-xs font-extrabold">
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
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0b57d0] hover:bg-[#0947ab] text-white text-xs font-bold transition-all cursor-pointer"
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
            Production Engineer final sign-off is now unlocked for breakdown{' '}
            {report.breakdownId}.
          </span>
        </div>
      )}

      {/* Exact PROBLEM ANALYSIS SHEET (Read-Only for Admin View Report) */}
      <div className="bg-white border border-[#cbd5e1] shadow-xs overflow-hidden">
        <ProblemAnalysisSheet sheet={reportSheet} isReadOnly />
      </div>

      {/* Admin Review & Approval */}
      <section className="print:hidden bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-5 sm:p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-[#f1f5f9] pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#0b57d0]" />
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
                className="w-full p-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-[#0f172a] disabled:opacity-60 focus:outline-none focus:border-[#0b57d0]"
              />
            </div>

            {approveError && (
              <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold">
                {approveError}
              </div>
            )}

            {canAdminApprove ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={isApproving}
                  onClick={handleApproveClose}
                  className="h-10 px-6 rounded-xl bg-[#15803d] hover:bg-[#166534] text-white text-xs font-bold shadow-[0_6px_16px_rgba(21,128,61,0.22)] inline-flex items-center gap-2 transition-all cursor-pointer disabled:opacity-60"
                >
                  {isApproving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>{isApproving ? 'Closing Breakdown...' : 'Approve & Close RCA'}</span>
                </button>
              </div>
            ) : (
              <p className="text-xs font-semibold text-[#64748b]">
                Only an Administrator can approve and close submitted RCA
                reports.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

export default RCAReportView;
