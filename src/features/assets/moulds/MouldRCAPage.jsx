import { useState, useEffect } from 'react';
import {
  Eye,
  Edit3,
  Plus,
  Calendar,
  RotateCcw,
  AlertCircle,
  Loader2,
  Lock,
  Send,
  Save,
  ShieldCheck,
  Undo2,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useAssets } from '../../../context/AssetContext';
import { useNotifications } from '../../../context/NotificationContext';
import Modal from '../../../components/common/Modal';
import StatusBadge from '../../../components/common/StatusBadge';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';
import {
  ENGINEER_OPTIONS,
  calculateDowntimeMinutes,
  formatDowntime,
  formatDateTimeDisplay,
} from '../../breakdowns/breakdownData';
import {
  MOULD_RCA_CATEGORIES,
  MOULD_RCA_STATUSES,
  PRODUCTION_IMPACT_OPTIONS,
} from '../assetData';

const inputCls =
  'w-full h-10 px-3 bg-white border border-[#d6deeb] rounded-xl text-xs font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] disabled:bg-[#f8fafc] disabled:text-[#475569]';
const textareaCls =
  'w-full p-3 bg-white border border-[#d6deeb] rounded-xl text-xs font-medium text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] disabled:bg-[#f8fafc] disabled:text-[#475569]';

const buildEmptyRca = (breakdown, nextRcaId, engineerName, engineerId) => ({
  rcaId: nextRcaId,
  breakdownId: breakdown.breakdownId,
  mouldId: breakdown.mouldId,
  mouldName: breakdown.mouldName,
  assignedEngineer: breakdown.assignedEngineer || engineerName || 'Unassigned',
  assignedEngineerId: engineerId || '',
  problemStatement: '',
  failureSymptoms: breakdown.failureSymptoms || '',
  productionImpact: breakdown.productionImpact || PRODUCTION_IMPACT_OPTIONS[0],
  observedFailureDetails: '',
  why1: '',
  why2: '',
  why3: '',
  why4: '',
  why5: '',
  rootCauseCategory: MOULD_RCA_CATEGORIES[0],
  identifiedRootCause: '',
  technicalExplanation: '',
  evidenceObservations: '',
  immediateCorrectiveAction: '',
  repairActionDetails: breakdown.repairActions || '',
  correctiveResponsiblePerson: breakdown.assignedEngineer || engineerName || '',
  correctiveTargetDate: '',
  correctiveActualDate: '',
  correctiveActionStatus: 'Pending',
  preventiveActionDescription: '',
  preventiveResponsiblePerson: breakdown.assignedEngineer || engineerName || '',
  preventiveTargetDate: '',
  verificationMethod: '',
  effectivenessVerification: '',
  preventiveActionStatus: 'Pending',
  submittedBy: '',
  submittedById: '',
  submittedDate: '',
  reviewedBy: '',
  reviewerId: '',
  reviewDate: '',
  reviewComments: '',
  status: 'Draft',
  approvalHistory: [],
});

const isRcaComplete = (rca) =>
  Boolean(
    rca?.problemStatement?.trim() &&
      rca?.why1?.trim() &&
      rca?.identifiedRootCause?.trim() &&
      rca?.immediateCorrectiveAction?.trim() &&
      rca?.preventiveActionDescription?.trim()
  );

const MouldRCAPage = () => {
  const { user, hasPermission } = useAuth();
  const {
    moulds,
    mouldBreakdowns,
    mouldRCAs,
    getNextMouldRcaId,
    saveMouldRCA,
    reviewMouldRCA,
  } = useAssets();

  // RBAC permissions (zero hardcoded role names)
  const canSubmitRca = hasPermission('breakdowns.submit_rca');
  const canApproveRca = hasPermission('breakdowns.close');

  const mouldById = moulds.reduce((acc, m) => {
    acc[m.id] = m;
    return acc;
  }, {});
  const breakdownById = mouldBreakdowns.reduce((acc, b) => {
    acc[b.breakdownId] = b;
    return acc;
  }, {});

  const [isLoading, setIsLoading] = useState(true);
  const { notify } = useNotifications();

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All Status');
  const [engineerFilter, setEngineerFilter] = useState('All Engineers');
  const [categoryFilter, setCategoryFilter] = useState('All Categories');
  const [selectedDate, setSelectedDate] = useState('');

  // Modal & Form State
  const [activeRca, setActiveRca] = useState(null);
  const [formError, setFormError] = useState('');
  const [reviewCommentsInput, setReviewCommentsInput] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setIsLoading(false), 180);
    return () => clearTimeout(timer);
  }, []);

  const showFeedback = (type, message) => {
    notify({
      type: type || 'info',
      title: type === 'error' ? 'Mould RCA Error' : 'Mould RCA Update',
      message,
      roles: ['Admin', 'Engineer'],
      route: '/assets/moulds/rca',
    });
  };

  // Eligible breakdowns (> 30 mins downtime) that do not have an RCA record yet
  const eligiblePendingBreakdowns = mouldBreakdowns.filter((b) => {
    const mins = calculateDowntimeMinutes(
      b.breakdownStartTime,
      b.actualRepairCompletionTime
    );
    const hasRca = mouldRCAs.some((r) => r.breakdownId === b.breakdownId);
    return !hasRca && (b.status === 'RCA Required' || (mins !== null && mins > 30));
  });

  // Enrich RCA rows with linked breakdown & mould data
  const enrichedRcas = mouldRCAs.map((r) => {
    const bd = breakdownById[r.breakdownId];
    const mould = mouldById[r.mouldId];
    const downtimeMins = bd
      ? calculateDowntimeMinutes(bd.breakdownStartTime, bd.actualRepairCompletionTime)
      : null;
    return {
      ...r,
      mouldName: mould?.name || r.mouldName || bd?.mouldName || '—',
      breakdownDate: bd?.breakdownDate || '—',
      downtimeMins,
      assignedEngineer: bd?.assignedEngineer || r.assignedEngineer || 'Unassigned',
    };
  });

  const filteredRcas = enrichedRcas.filter((row) => {
    const matchesStatus =
      statusFilter === 'All Status' || row.status === statusFilter;
    const matchesEng =
      engineerFilter === 'All Engineers' || row.assignedEngineer === engineerFilter;
    const matchesCat =
      categoryFilter === 'All Categories' || row.rootCauseCategory === categoryFilter;
    const matchesDate = !selectedDate || row.breakdownDate === selectedDate;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      [row.rcaId, row.breakdownId, row.mouldId, row.mouldName]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    return (
      matchesStatus && matchesEng && matchesCat && matchesDate && matchesSearch
    );
  });

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems: paginatedRcas,
    setCurrentPage,
  } = usePagination(
    filteredRcas,
    10,
    `${searchQuery}|${statusFilter}|${engineerFilter}|${categoryFilter}|${selectedDate}`
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('All Status');
    setEngineerFilter('All Engineers');
    setCategoryFilter('All Categories');
    setSelectedDate('');
  };

  const handleCreateForBreakdown = (bd) => {
    if (!canSubmitRca) return;
    setFormError('');
    setReviewCommentsInput('');
    setActiveRca(
      buildEmptyRca(
        bd,
        getNextMouldRcaId(),
        user?.name || '',
        user?.employeeCode || user?.id || ''
      )
    );
  };

  const handleOpenRca = (rca) => {
    setFormError('');
    setReviewCommentsInput(rca.reviewComments || '');
    setActiveRca({ ...rca });
  };

  const linkedBreakdown = activeRca ? breakdownById[activeRca.breakdownId] : null;
  const linkedDowntimeMins = linkedBreakdown
    ? calculateDowntimeMinutes(
        linkedBreakdown.breakdownStartTime,
        linkedBreakdown.actualRepairCompletionTime
      )
    : null;

  const isEditableByEngineer =
    Boolean(activeRca) &&
    canSubmitRca &&
    (activeRca.status === 'Draft' || activeRca.status === 'Returned for Correction');

  const isReviewableByAdmin =
    Boolean(activeRca) &&
    canApproveRca &&
    (activeRca.status === 'Submitted' || activeRca.status === 'Under Review') &&
    (!activeRca.submittedById ||
      activeRca.submittedById !== (user?.employeeCode || user?.id));

  const handleSaveDraft = () => {
    if (!activeRca || !isEditableByEngineer) return;
    setFormError('');
    const saved = saveMouldRCA(activeRca, 'Draft', user);
    setActiveRca(saved);
    showFeedback('success', `Draft saved (${saved.rcaId}).`);
  };

  const handleSubmitRca = (e) => {
    e.preventDefault();
    if (!activeRca || !isEditableByEngineer) return;
    setFormError('');

    if (!isRcaComplete(activeRca)) {
      setFormError(
        'Please complete Problem Statement, Why 1, Identified Root Cause, Immediate Corrective Action, and Preventive Action before submitting.'
      );
      return;
    }

    const saved = saveMouldRCA(activeRca, 'Submit', user);
    setActiveRca(null);
    showFeedback(
      'success',
      `RCA ${saved.rcaId} submitted for Admin review. Admin has been notified.`
    );
  };

  const handleAdminDecision = (decision) => {
    if (!activeRca || !isReviewableByAdmin) return;
    setFormError('');

    if (decision === 'Approve' && !isRcaComplete(activeRca)) {
      setFormError('Cannot approve RCA while required RCA fields are incomplete.');
      return;
    }
    if (decision === 'Return' && !reviewCommentsInput.trim()) {
      setFormError('Please enter Review Comments when returning RCA for correction.');
      return;
    }

    reviewMouldRCA(activeRca.rcaId, decision, reviewCommentsInput, user);
    setActiveRca(null);
    showFeedback(
      'success',
      decision === 'Approve'
        ? `RCA ${activeRca.rcaId} approved. Breakdown is now eligible for closure.`
        : `RCA ${activeRca.rcaId} returned to Engineer for correction.`
    );
  };

  return (
    <div className="space-y-5">
      {/* Pending Eligible Breakdowns Requiring RCA */}
      {eligiblePendingBreakdowns.length > 0 && (
        <section className="bg-white rounded-2xl border border-[#fed7aa] p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-[#c2410c]">
                Mould Breakdowns Requiring RCA (&gt; 30 mins Downtime)
              </h3>
              <p className="text-xs text-[#64748b] mt-0.5">
                RCA records must be created from an eligible linked mould breakdown.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-[#fff4e5] text-[#c2410c] text-xs font-bold">
              {eligiblePendingBreakdowns.length} Pending
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {eligiblePendingBreakdowns.map((bd) => (
              <div
                key={bd.breakdownId}
                className="p-3.5 rounded-xl bg-[#fffaf5] border border-[#fed7aa] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#0f172a] truncate">
                    {bd.breakdownId} · {bd.mouldId} — {bd.mouldName}
                  </p>
                  <p className="text-[11px] text-[#64748b] truncate">
                    Engineer: {bd.assignedEngineer} ·{' '}
                    {formatDowntime(
                      calculateDowntimeMinutes(
                        bd.breakdownStartTime,
                        bd.actualRepairCompletionTime
                      )
                    )}
                  </p>
                </div>
                {canSubmitRca && (
                  <button
                    type="button"
                    onClick={() => handleCreateForBreakdown(bd)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create RCA</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* RCA Management Table Card */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Mould RCA Management Register
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Root Cause Analysis (5-Whys) &amp; CAPA linked to mould breakdown incidents
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#eef4ff] text-[#0c1bd6] text-xs font-bold self-start sm:self-auto">
              {filteredRcas.length} RCA Records
            </span>
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search RCA ID, Breakdown ID, Mould ID, Mould Name..."
              className="w-full sm:w-72"
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
            >
              <option value="All Status">All Status</option>
              {MOULD_RCA_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={engineerFilter}
              onChange={(e) => setEngineerFilter(e.target.value)}
              className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
            >
              <option value="All Engineers">All Engineers</option>
              {ENGINEER_OPTIONS.map((eng) => (
                <option key={eng} value={eng}>
                  {eng}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 px-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer"
            >
              <option value="All Categories">All Root Cause Categories</option>
              {MOULD_RCA_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div className="relative">
              <Calendar className="w-3.5 h-3.5 text-[#0c1bd6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                title="Filter by Breakdown Date"
                className="h-9 pl-8 pr-3 bg-[#f3f6fb] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none cursor-pointer"
              />
            </div>

            {(searchQuery ||
              statusFilter !== 'All Status' ||
              engineerFilter !== 'All Engineers' ||
              categoryFilter !== 'All Categories' ||
              selectedDate) && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="h-9 px-3 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          {isLoading ? (
            <div className="py-14 flex flex-col items-center justify-center gap-2 text-xs font-semibold text-[#64748b]">
              <Loader2 className="w-5 h-5 animate-spin text-[#0c1bd6]" />
              <span>Loading mould RCA records...</span>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                  <th className="py-3.5 px-4 whitespace-nowrap">RCA ID</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Breakdown ID</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Mould ID</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Mould Name</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Breakdown Date</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Downtime</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Root Cause Category</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">RCA Status</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Assigned Engineer</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Submitted Date</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Reviewed By</th>
                  <th className="py-3.5 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f5f9] text-[13px]">
                {paginatedRcas.map((row) => {
                  const canEditRow =
                    canSubmitRca &&
                    (row.status === 'Draft' || row.status === 'Returned for Correction');
                  return (
                    <tr key={row.rcaId} className="hover:bg-[#f8fafc] transition-colors">
                      <td className="py-3.5 px-4 font-bold text-[#0c1bd6] whitespace-nowrap">
                        {row.rcaId}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#334155] whitespace-nowrap">
                        {row.breakdownId}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#0f172a] whitespace-nowrap">
                        {row.mouldId}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#334155] whitespace-nowrap">
                        {row.mouldName}
                      </td>
                      <td className="py-3.5 px-4 text-[#64748b] whitespace-nowrap">
                        {row.breakdownDate}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#b91c1c] whitespace-nowrap">
                        {formatDowntime(row.downtimeMins)}
                      </td>
                      <td className="py-3.5 px-4 text-[#334155] font-medium whitespace-nowrap">
                        {row.rootCauseCategory}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusBadge status={row.status} showDot />
                      </td>
                      <td className="py-3.5 px-4 text-[#334155] font-semibold whitespace-nowrap">
                        {row.assignedEngineer}
                      </td>
                      <td className="py-3.5 px-4 text-[#64748b] whitespace-nowrap">
                        {row.submittedDate || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-[#64748b] whitespace-nowrap">
                        {row.reviewedBy || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenRca(row)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          {canEditRow ? (
                            <Edit3 className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {canEditRow
                              ? 'Edit / Submit'
                              : canApproveRca &&
                                (row.status === 'Submitted' ||
                                  row.status === 'Under Review')
                              ? 'Review RCA'
                              : 'View Details'}
                          </span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredRcas.length === 0 && (
                  <tr>
                    <td colSpan={12} className="py-10 text-center text-sm text-[#64748b]">
                      No mould RCA records match your current search or filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          startItem={startItem}
          endItem={endItem}
          onPageChange={setCurrentPage}
        />
      </section>

      {/* Mould RCA Form / Review Modal */}
      <Modal
        isOpen={Boolean(activeRca)}
        onClose={() => setActiveRca(null)}
        title={activeRca ? `Mould RCA — ${activeRca.rcaId}` : ''}
        subtitle={
          activeRca
            ? `Linked Breakdown: ${activeRca.breakdownId} · Mould: ${activeRca.mouldId}`
            : ''
        }
        maxWidth="max-w-4xl"
        scrollable
      >
        {activeRca && (
          <form onSubmit={handleSubmitRca} className="p-6 space-y-6 text-xs overflow-y-auto">
            {formError && (
              <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-[#b91c1c] font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {!isEditableByEngineer && (
              <div className="p-3 rounded-xl bg-[#f8fafc] border border-[#d6deeb] text-[#475569] font-semibold flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#0c1bd6] shrink-0" />
                <span>
                  Technical RCA fields are read-only ({activeRca.status}).
                  {isReviewableByAdmin &&
                    ' Review the details below to Approve or Return for Correction.'}
                </span>
              </div>
            )}

            {/* Read-Only Linked Breakdown Information */}
            <div className="p-4 rounded-2xl bg-[#f8fafc] border border-[#edf1f7] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#0c1bd6]">
                  Linked Mould Breakdown Details (Read-Only)
                </h4>
                <StatusBadge status={activeRca.status} showDot />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  ['Breakdown ID', activeRca.breakdownId],
                  ['Mould ID', activeRca.mouldId],
                  ['Mould Name', activeRca.mouldName],
                  [
                    'Breakdown Date & Time',
                    linkedBreakdown
                      ? formatDateTimeDisplay(linkedBreakdown.breakdownStartTime)
                      : '—',
                  ],
                  ['Reported By', linkedBreakdown?.reportedBy || '—'],
                  ['Total Downtime', formatDowntime(linkedDowntimeMins)],
                  ['Failure Symptoms', linkedBreakdown?.failureSymptoms || '—'],
                  ['Breakdown Description', linkedBreakdown?.problemDescription || '—'],
                  ['Repair Details', linkedBreakdown?.repairActions || '—'],
                ].map(([label, val]) => (
                  <div key={label} className="bg-white p-2.5 rounded-xl border border-[#edf1f7]">
                    <p className="text-[10px] font-bold uppercase text-[#64748b]">{label}</p>
                    <p className="font-bold text-[#0f172a] mt-0.5 break-words">{val}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* 1. Problem Description */}
            <div className="space-y-3">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#334155]">
                1. Problem Description
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-[#334155] mb-1">
                    Problem Statement *
                  </label>
                  <textarea
                    rows={2}
                    disabled={!isEditableByEngineer}
                    value={activeRca.problemStatement}
                    onChange={(e) =>
                      setActiveRca({ ...activeRca, problemStatement: e.target.value })
                    }
                    className={textareaCls}
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#334155] mb-1">
                    Failure Symptoms
                  </label>
                  <input
                    type="text"
                    disabled={!isEditableByEngineer}
                    value={activeRca.failureSymptoms}
                    onChange={(e) =>
                      setActiveRca({ ...activeRca, failureSymptoms: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#334155] mb-1">
                    Production Impact
                  </label>
                  <select
                    disabled={!isEditableByEngineer}
                    value={activeRca.productionImpact}
                    onChange={(e) =>
                      setActiveRca({ ...activeRca, productionImpact: e.target.value })
                    }
                    className={inputCls}
                  >
                    {PRODUCTION_IMPACT_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-[#334155] mb-1">
                    Observed Failure Details
                  </label>
                  <textarea
                    rows={2}
                    disabled={!isEditableByEngineer}
                    value={activeRca.observedFailureDetails}
                    onChange={(e) =>
                      setActiveRca({
                        ...activeRca,
                        observedFailureDetails: e.target.value,
                      })
                    }
                    className={textareaCls}
                  />
                </div>
              </div>
            </div>

            {/* 2. 5 Why Analysis */}
            <div className="space-y-2.5 pt-2 border-t border-[#f1f5f9]">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#334155]">
                2. 5 Why Analysis
              </h4>
              {[1, 2, 3, 4, 5].map((num) => {
                const key = `why${num}`;
                return (
                  <div key={key}>
                    <label className="block font-bold text-[#475569] mb-1">
                      Why {num} {num === 1 ? '*' : ''}
                    </label>
                    <input
                      type="text"
                      disabled={!isEditableByEngineer}
                      value={activeRca[key] || ''}
                      onChange={(e) =>
                        setActiveRca({ ...activeRca, [key]: e.target.value })
                      }
                      placeholder={`Enter causal step ${num}...`}
                      className={inputCls}
                    />
                  </div>
                );
              })}
            </div>

            {/* 3. Root Cause */}
            <div className="space-y-3 pt-2 border-t border-[#f1f5f9]">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#334155]">
                3. Root Cause
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-[#334155] mb-1">
                    Root Cause Category *
                  </label>
                  <select
                    disabled={!isEditableByEngineer}
                    value={activeRca.rootCauseCategory}
                    onChange={(e) =>
                      setActiveRca({ ...activeRca, rootCauseCategory: e.target.value })
                    }
                    className={inputCls}
                  >
                    {MOULD_RCA_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#334155] mb-1">
                    Identified Root Cause *
                  </label>
                  <input
                    type="text"
                    disabled={!isEditableByEngineer}
                    value={activeRca.identifiedRootCause}
                    onChange={(e) =>
                      setActiveRca({
                        ...activeRca,
                        identifiedRootCause: e.target.value,
                      })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#334155] mb-1">
                    Technical Explanation
                  </label>
                  <textarea
                    rows={2}
                    disabled={!isEditableByEngineer}
                    value={activeRca.technicalExplanation}
                    onChange={(e) =>
                      setActiveRca({
                        ...activeRca,
                        technicalExplanation: e.target.value,
                      })
                    }
                    className={textareaCls}
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#334155] mb-1">
                    Evidence / Observations
                  </label>
                  <textarea
                    rows={2}
                    disabled={!isEditableByEngineer}
                    value={activeRca.evidenceObservations}
                    onChange={(e) =>
                      setActiveRca({
                        ...activeRca,
                        evidenceObservations: e.target.value,
                      })
                    }
                    className={textareaCls}
                  />
                </div>
              </div>
            </div>

            {/* 4. Corrective Action */}
            <div className="space-y-3 pt-2 border-t border-[#f1f5f9]">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#334155]">
                4. Corrective Action
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-bold text-[#334155] mb-1">
                    Immediate Corrective Action *
                  </label>
                  <textarea
                    rows={2}
                    disabled={!isEditableByEngineer}
                    value={activeRca.immediateCorrectiveAction}
                    onChange={(e) =>
                      setActiveRca({
                        ...activeRca,
                        immediateCorrectiveAction: e.target.value,
                      })
                    }
                    className={textareaCls}
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#334155] mb-1">
                    Repair / Action Details
                  </label>
                  <textarea
                    rows={2}
                    disabled={!isEditableByEngineer}
                    value={activeRca.repairActionDetails}
                    onChange={(e) =>
                      setActiveRca({
                        ...activeRca,
                        repairActionDetails: e.target.value,
                      })
                    }
                    className={textareaCls}
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#334155] mb-1">
                    Responsible Person
                  </label>
                  <input
                    type="text"
                    disabled={!isEditableByEngineer}
                    value={activeRca.correctiveResponsiblePerson}
                    onChange={(e) =>
                      setActiveRca({
                        ...activeRca,
                        correctiveResponsiblePerson: e.target.value,
                      })
                    }
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block font-bold text-[#334155] mb-1">Target</label>
                    <input
                      type="date"
                      disabled={!isEditableByEngineer}
                      value={activeRca.correctiveTargetDate}
                      onChange={(e) =>
                        setActiveRca({
                          ...activeRca,
                          correctiveTargetDate: e.target.value,
                        })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#334155] mb-1">Actual</label>
                    <input
                      type="date"
                      disabled={!isEditableByEngineer}
                      value={activeRca.correctiveActualDate}
                      onChange={(e) =>
                        setActiveRca({
                          ...activeRca,
                          correctiveActualDate: e.target.value,
                        })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#334155] mb-1">Status</label>
                    <select
                      disabled={!isEditableByEngineer}
                      value={activeRca.correctiveActionStatus}
                      onChange={(e) =>
                        setActiveRca({
                          ...activeRca,
                          correctiveActionStatus: e.target.value,
                        })
                      }
                      className={inputCls}
                    >
                      <option value="Pending">Pending</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* 5. Preventive Action */}
            <div className="space-y-3 pt-2 border-t border-[#f1f5f9]">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#334155]">
                5. Preventive Action
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-[#334155] mb-1">
                    Preventive Action Description *
                  </label>
                  <textarea
                    rows={2}
                    disabled={!isEditableByEngineer}
                    value={activeRca.preventiveActionDescription}
                    onChange={(e) =>
                      setActiveRca({
                        ...activeRca,
                        preventiveActionDescription: e.target.value,
                      })
                    }
                    className={textareaCls}
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#334155] mb-1">
                    Responsible Person
                  </label>
                  <input
                    type="text"
                    disabled={!isEditableByEngineer}
                    value={activeRca.preventiveResponsiblePerson}
                    onChange={(e) =>
                      setActiveRca({
                        ...activeRca,
                        preventiveResponsiblePerson: e.target.value,
                      })
                    }
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-bold text-[#334155] mb-1">
                      Target Date
                    </label>
                    <input
                      type="date"
                      disabled={!isEditableByEngineer}
                      value={activeRca.preventiveTargetDate}
                      onChange={(e) =>
                        setActiveRca({
                          ...activeRca,
                          preventiveTargetDate: e.target.value,
                        })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#334155] mb-1">
                      Action Status
                    </label>
                    <select
                      disabled={!isEditableByEngineer}
                      value={activeRca.preventiveActionStatus}
                      onChange={(e) =>
                        setActiveRca({
                          ...activeRca,
                          preventiveActionStatus: e.target.value,
                        })
                      }
                      className={inputCls}
                    >
                      <option value="Pending">Pending</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Verified">Verified</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-[#334155] mb-1">
                    Verification Method
                  </label>
                  <input
                    type="text"
                    disabled={!isEditableByEngineer}
                    value={activeRca.verificationMethod}
                    onChange={(e) =>
                      setActiveRca({ ...activeRca, verificationMethod: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#334155] mb-1">
                    Effectiveness Verification
                  </label>
                  <input
                    type="text"
                    disabled={!isEditableByEngineer}
                    value={activeRca.effectivenessVerification}
                    onChange={(e) =>
                      setActiveRca({
                        ...activeRca,
                        effectivenessVerification: e.target.value,
                      })
                    }
                    className={inputCls}
                  />
                </div>
              </div>
            </div>

            {/* 6. Review Information */}
            <div className="space-y-3 pt-2 border-t border-[#f1f5f9]">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#334155]">
                6. Review Information &amp; Approval History
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  ['Submitted By', activeRca.submittedBy || '—'],
                  ['Submitted Date', activeRca.submittedDate || '—'],
                  ['Reviewed By', activeRca.reviewedBy || '—'],
                  ['Review Date', activeRca.reviewDate || '—'],
                ].map(([label, val]) => (
                  <div key={label} className="p-2.5 rounded-xl bg-[#f8fafc] border border-[#edf1f7]">
                    <p className="text-[10px] font-bold uppercase text-[#64748b]">{label}</p>
                    <p className="font-bold text-[#0f172a] mt-0.5">{val}</p>
                  </div>
                ))}
              </div>

              <div>
                <label className="block font-bold text-[#334155] mb-1">
                  Review Comments {isReviewableByAdmin ? '(Required if returning)' : ''}
                </label>
                <textarea
                  rows={2}
                  disabled={!isReviewableByAdmin}
                  value={isReviewableByAdmin ? reviewCommentsInput : activeRca.reviewComments}
                  onChange={(e) => setReviewCommentsInput(e.target.value)}
                  placeholder="Admin review comments..."
                  className={textareaCls}
                />
              </div>

              {Array.isArray(activeRca.approvalHistory) &&
                activeRca.approvalHistory.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#f8fafc] border border-[#edf1f7] space-y-1.5">
                    <p className="text-[11px] font-bold text-[#475569]">Approval History</p>
                    {activeRca.approvalHistory.map((h, i) => (
                      <div key={i} className="text-[11px] text-[#334155] flex justify-between gap-2">
                        <span>
                          <strong>{h.action}</strong> by {h.actor}
                          {h.comments ? ` — "${h.comments}"` : ''}
                        </span>
                        <span className="text-[#64748b] shrink-0">{h.timestamp}</span>
                      </div>
                    ))}
                  </div>
                )}
            </div>

            {/* Footer Action Buttons */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-[#f1f5f9]">
              <button
                type="button"
                onClick={() => setActiveRca(null)}
                className="px-4 py-2.5 rounded-xl bg-[#f1f5f9] text-[#334155] font-bold cursor-pointer"
              >
                Close
              </button>

              {isEditableByEngineer && (
                <>
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#eef4ff] text-[#0c1bd6] font-bold cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Draft</span>
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0c1bd6] text-white font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit for Review</span>
                  </button>
                </>
              )}

              {isReviewableByAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => handleAdminDecision('Return')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#feeceb] hover:bg-red-200/70 text-[#b91c1c] font-bold cursor-pointer"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Return for Correction</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdminDecision('Approve')}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white font-bold cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Approve RCA</span>
                  </button>
                </>
              )}
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default MouldRCAPage;
