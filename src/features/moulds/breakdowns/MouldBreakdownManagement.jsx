import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  FileText,
  Loader2,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import Modal from '../../../components/common/Modal';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { useAuth } from '../../../context/AuthContext';
import { usePagination } from '../../../hooks/usePagination';
import { listMoulds } from '../services/mouldsApi';
import { listMouldSpareParts } from '../services/mouldSparePartsApi';
import {
  closeMouldBreakdown,
  createMouldBreakdown,
  deleteMouldBreakdown,
  extractMouldApiError,
  getMouldBreakdownById,
  listMouldBreakdowns,
  listMouldRCAs,
  MOULD_MINOR_THRESHOLD_MINUTES,
  resolveMouldBreakdown,
  updateMouldBreakdown,
} from '../services/mouldBreakdownsApi';
import MouldBreakdownCallSlip from './MouldBreakdownCallSlip';

const STATUS_OPTIONS = [
  'Pending Engineer Update',
  'Pending Prod Eng Sign-off',
  'Pending RCA',
  'Pending Admin Approval',
  'Closed',
];

const getTodayIso = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getNowTimeHHMM = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

const formatShortDateTime = (val) => {
  if (!val) return '—';
  const str = String(val).trim();
  if (!str) return '—';
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return str;
  return parsed.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getStatusBadgeStyle = (status) => {
  switch (status) {
    case 'Pending Engineer Update':
      return 'bg-[#fff7ed] border-[#fed7aa] text-[#c2410c]';
    case 'Pending Prod Eng Sign-off':
      return 'bg-[#ecfdf5] border-[#a7f3d0] text-[#059669]';
    case 'Pending RCA':
      return 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]';
    case 'Pending Admin Approval':
      return 'bg-[#f5f3ff] border-[#ddd6fe] text-[#6d28d9]';
    case 'Closed':
      return 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]';
    default:
      return 'bg-[#f8fafc] border-[#e2e8f0] text-[#475569]';
  }
};

const getPriorityBadgeStyle = (priority) => {
  switch (priority) {
    case 'Critical':
      return 'bg-[#fee2e2] text-[#991b1b]';
    case 'High':
      return 'bg-[#ffedd5] text-[#9a3412]';
    case 'Medium':
      return 'bg-[#fef9c3] text-[#854d0e]';
    default:
      return 'bg-[#f1f5f9] text-[#475569]';
  }
};

const breakdownToSlipForm = (b, fallbackUserName = '', mode = 'view') => ({
  mouldBreakdownId: b.mould_breakdown_id,
  breakdownCode: b.breakdown_code,
  mouldId: b.mould_id,
  partNo: b.part_no,
  mouldName: b.mould_name,
  mouldLabel: b.mouldLabel,
  breakdownDate: b.breakdownDate || getTodayIso(),
  breakdownTime: b.raisedAt
    ? String(b.raisedAt).slice(11, 16)
    : getNowTimeHHMM(),
  raisedAt: b.raisedAt || null,
  problemDescription: b.problemDescription || '',
  correctiveAction: b.correctiveAction || '',
  rootCause: b.rootCause || '',
  preventiveAction: b.preventiveAction || '',
  handoverAt:
    b.handoverAt ||
    (mode === 'engineer_update' ? `${getTodayIso()}T${getNowTimeHHMM()}` : ''),
  startMouldTime:
    b.actualRepairCompletionTime ||
    (mode === 'prod_signoff' ? getNowTimeHHMM() : ''),
  sparePartsUsed: [],
  sparePartsSummary: b.sparePartsSummary || '',
  complainBy: b.complainBy || '',
  attendedBy:
    b.attendedBy || (mode === 'engineer_update' ? fallbackUserName : ''),
  maintenanceInchargeSig:
    b.maintenanceInchargeSig ||
    (mode === 'engineer_update' ? fallbackUserName : ''),
  productionInchargeSig:
    b.productionInchargeSig ||
    (mode === 'prod_signoff' ? fallbackUserName : ''),
  status: b.status || 'Pending Engineer Update',
  requiresRca: Boolean(b.requires_rca),
  mouldRcaId: b.mould_rca_id || null,
  rcaStatus: b.rcaStatus || null,
  downtimeMinutes: b.downtime_minutes ?? null,
});

const MouldBreakdownManagement = () => {
  const navigate = useNavigate();
  const { user, activeRole, hasPermission } = useAuth();

  const normalizedRole = String(activeRole || user?.role || '')
    .trim()
    .toLowerCase();
  const isAdmin =
    normalizedRole === 'admin' ||
    hasPermission('admin.manage_users') ||
    hasPermission('admin.manage_roles');
  const isProductionEngineerRole = normalizedRole === 'production engineer';
  const isEngineerRole =
    normalizedRole === 'engineer' ||
    normalizedRole === 'maintenance engineer' ||
    normalizedRole === 'mould engineer';

  const canReportBreakdown = hasPermission('breakdowns.report');
  const canUpdateRepair = hasPermission('breakdowns.update_repair');
  const canSubmitRca = hasPermission('breakdowns.submit_rca');
  const canCloseRca = hasPermission('breakdowns.close');

  // Exact Maintenance RBAC parity
  const canCreateBreakdown =
    isAdmin ||
    isProductionEngineerRole ||
    (canReportBreakdown && !isEngineerRole);
  const canResolve =
    isEngineerRole || (canUpdateRepair && !isAdmin && !isProductionEngineerRole);
  const canProdSignoffRole = isAdmin || isProductionEngineerRole;
  const canOpenRca = isAdmin || canSubmitRca || canCloseRca;

  // Data state
  const [breakdowns, setBreakdowns] = useState([]);
  const [rcaByBreakdownId, setRcaByBreakdownId] = useState({});
  const [moulds, setMoulds] = useState([]);
  const [mouldSpareParts, setMouldSpareParts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState(null);

  // Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [requiresRcaFilter, setRequiresRcaFilter] = useState('');

  // Unified Breakdown Call Slip Sheet Modal (used for ALL stages: create, engineer_update, prod_signoff, view)
  const [isSlipOpen, setIsSlipOpen] = useState(false);
  const [slipMode, setSlipMode] = useState('create');
  const [slipForm, setSlipForm] = useState({});
  const [isSubmittingSlip, setIsSubmittingSlip] = useState(false);
  const [slipError, setSlipError] = useState('');

  // Soft-Delete Confirmation Modal state
  const [deletingBreakdown, setDeletingBreakdown] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchBreakdowns = useCallback(
    async ({ signal } = {}) => {
      setIsLoading(true);
      setLoadError('');
      try {
        const [bdResult, rcaResult] = await Promise.allSettled([
          listMouldBreakdowns({
            search: debouncedSearch,
            status: statusFilter,
            category: categoryFilter,
            requiresRca: requiresRcaFilter,
            page: 1,
            pageSize: 200,
            signal,
          }),
          listMouldRCAs({ page: 1, pageSize: 500, signal }),
        ]);
        if (signal?.aborted) return;

        if (bdResult.status === 'fulfilled') {
          setBreakdowns(bdResult.value.items);
        } else {
          const err = bdResult.reason;
          if (err?.isAborted || err?.name === 'AbortError') return;
          setLoadError(
            extractMouldApiError(
              err,
              'Unable to load mould breakdowns from the server.'
            )
          );
        }

        if (rcaResult.status === 'fulfilled') {
          const map = {};
          for (const r of rcaResult.value.items || []) {
            if (r?.mouldBreakdownId) {
              map[r.mouldBreakdownId] = r;
            }
          }
          setRcaByBreakdownId(map);
        }
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [debouncedSearch, statusFilter, categoryFilter, requiresRcaFilter]
  );

  // Load live moulds & mould spare parts for Call Slip pickers
  const refreshLookups = useCallback(async (signal) => {
    const [mRes, spRes] = await Promise.allSettled([
      listMoulds({ page: 1, pageSize: 500, signal }),
      listMouldSpareParts({ page: 1, pageSize: 500, signal }),
    ]);
    if (signal?.aborted) return;
    if (mRes.status === 'fulfilled') setMoulds(mRes.value.items || []);
    if (spRes.status === 'fulfilled')
      setMouldSpareParts(spRes.value.items || []);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let isMounted = true;
    (async () => {
      const [mRes, spRes] = await Promise.allSettled([
        listMoulds({ page: 1, pageSize: 500, signal: controller.signal }),
        listMouldSpareParts({
          page: 1,
          pageSize: 500,
          signal: controller.signal,
        }),
      ]);
      if (!isMounted || controller.signal.aborted) return;
      if (mRes.status === 'fulfilled') setMoulds(mRes.value.items || []);
      if (spRes.status === 'fulfilled') {
        setMouldSpareParts(spRes.value.items || []);
      }
    })();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let isMounted = true;
    (async () => {
      try {
        const [bdResult, rcaResult] = await Promise.allSettled([
          listMouldBreakdowns({
            search: debouncedSearch,
            status: statusFilter,
            category: categoryFilter,
            requiresRca: requiresRcaFilter,
            page: 1,
            pageSize: 200,
            signal: controller.signal,
          }),
          listMouldRCAs({
            page: 1,
            pageSize: 500,
            signal: controller.signal,
          }),
        ]);
        if (!isMounted || controller.signal.aborted) return;

        if (bdResult.status === 'fulfilled') {
          setBreakdowns(bdResult.value.items);
          setLoadError('');
        } else {
          const err = bdResult.reason;
          if (err?.isAborted || err?.name === 'AbortError') return;
          setLoadError(
            extractMouldApiError(
              err,
              'Unable to load mould breakdowns from the server.'
            )
          );
        }

        if (rcaResult.status === 'fulfilled') {
          const map = {};
          for (const r of rcaResult.value.items || []) {
            if (r?.mouldBreakdownId) {
              map[r.mouldBreakdownId] = r;
            }
          }
          setRcaByBreakdownId(map);
        }
      } finally {
        if (isMounted && !controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [debouncedSearch, statusFilter, categoryFilter, requiresRcaFilter]);

  const kpis = useMemo(() => {
    const active = breakdowns.filter((b) => b.isActive !== false);
    return {
      total: active.length,
      pendingUpdate: active.filter(
        (b) => b.status === 'Pending Engineer Update'
      ).length,
      pendingRca: active.filter(
        (b) =>
          b.status === 'Pending RCA' || (b.requires_rca && b.status !== 'Closed')
      ).length,
      closed: active.filter((b) => b.status === 'Closed').length,
    };
  }, [breakdowns]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || statusFilter || categoryFilter || requiresRcaFilter
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setDebouncedSearch('');
    setStatusFilter('');
    setCategoryFilter('');
    setRequiresRcaFilter('');
    setFeedbackBanner(null);
  };

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems: paginatedBreakdowns,
    setCurrentPage,
  } = usePagination(
    breakdowns,
    10,
    `${debouncedSearch}|${statusFilter}|${categoryFilter}|${requiresRcaFilter}`
  );

  // Open Unified Breakdown Call Slip in the requested stage mode
  const handleOpenCreateSlip = () => {
    setSlipError('');
    setSlipMode('create');
    setSlipForm({
      mouldId: '',
      breakdownDate: getTodayIso(),
      breakdownTime: getNowTimeHHMM(),
      problemDescription: '',
      complainBy: user?.name || '',
      sparePartsUsed: [],
    });
    setIsSlipOpen(true);
  };

  const handleOpenStageSlip = async (breakdown, mode) => {
    setSlipError('');
    setSlipMode(mode);
    const linkedRca = rcaByBreakdownId[breakdown.mould_breakdown_id] || null;
    const enriched = linkedRca
      ? {
          ...breakdown,
          mould_rca_id: breakdown.mould_rca_id || linkedRca.mouldRcaId,
          rcaStatus: breakdown.rcaStatus || linkedRca.status,
        }
      : breakdown;
    setSlipForm(breakdownToSlipForm(enriched, user?.name || '', mode));
    setIsSlipOpen(true);

    try {
      const fresh = await getMouldBreakdownById(breakdown.mould_breakdown_id);
      if (fresh) {
        const freshEnriched = linkedRca
          ? {
              ...fresh,
              mould_rca_id: fresh.mould_rca_id || linkedRca.mouldRcaId,
              rcaStatus: fresh.rcaStatus || linkedRca.status,
            }
          : fresh;
        setSlipForm(breakdownToSlipForm(freshEnriched, user?.name || '', mode));
      }
    } catch {
      // Keep row values as fallback
    }
  };

  // Unified Submit for Stage 1 (Create), Stage 2 (Engineer Resolve), Stage 3 (Prod Eng Sign-off / Close)
  const handleSlipSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingSlip || slipMode === 'view') return;

    setIsSubmittingSlip(true);
    setSlipError('');

    try {
      if (slipMode === 'create') {
        const selectedMouldId = Number(slipForm.mouldId);
        if (!selectedMouldId) {
          setSlipError('Please select a mould.');
          setIsSubmittingSlip(false);
          return;
        }
        if (!String(slipForm.problemDescription || '').trim()) {
          setSlipError('Problem description is required.');
          setIsSubmittingSlip(false);
          return;
        }
        const res = await createMouldBreakdown({
          mould_id: selectedMouldId,
          breakdown_date: slipForm.breakdownDate || getTodayIso(),
          breakdown_time: slipForm.breakdownTime || getNowTimeHHMM(),
          problem_description: String(slipForm.problemDescription).trim(),
          complain_by: String(slipForm.complainBy || user?.name || '').trim(),
        });
        setIsSlipOpen(false);
        setFeedbackBanner({
          type: 'success',
          message: res.message || 'Mould breakdown reported successfully.',
        });
      } else if (slipMode === 'engineer_update') {
        if (!String(slipForm.correctiveAction || '').trim()) {
          setSlipError('Corrective action is required.');
          setIsSubmittingSlip(false);
          return;
        }
        const validSpareParts = (slipForm.sparePartsUsed || [])
          .filter((sp) => Number(sp.part_id) > 0 && Number(sp.quantity_used) > 0)
          .map((sp) => ({
            part_id: Number(sp.part_id),
            quantity_used: Number(sp.quantity_used),
          }));

        const res = await resolveMouldBreakdown(slipForm.mouldBreakdownId, {
          handover_at: slipForm.handoverAt || undefined,
          corrective_action: String(slipForm.correctiveAction).trim(),
          root_cause: String(slipForm.rootCause || '').trim() || null,
          preventive_action:
            String(slipForm.preventiveAction || '').trim() || null,
          attended_by: String(slipForm.attendedBy || user?.name || '').trim(),
          maintenance_incharge_sig: String(
            slipForm.maintenanceInchargeSig || user?.name || ''
          ).trim(),
          spare_parts_used: validSpareParts,
        });
        setIsSlipOpen(false);
        setFeedbackBanner({
          type: 'success',
          message: res.message || 'Repair update submitted successfully.',
        });
        refreshLookups();
      } else if (slipMode === 'edit' && isAdmin) {
        const res = await updateMouldBreakdown(slipForm.mouldBreakdownId, {
          mould_id: Number(slipForm.mouldId) || undefined,
          breakdown_date: slipForm.breakdownDate || undefined,
          problem_description: String(slipForm.problemDescription || '').trim(),
          complain_by: String(slipForm.complainBy || '').trim() || null,
          attended_by: String(slipForm.attendedBy || '').trim() || null,
          corrective_action:
            String(slipForm.correctiveAction || '').trim() || null,
          root_cause: String(slipForm.rootCause || '').trim() || null,
          preventive_action:
            String(slipForm.preventiveAction || '').trim() || null,
          handover_at: slipForm.handoverAt || null,
          maintenance_incharge_sig:
            String(slipForm.maintenanceInchargeSig || '').trim() || null,
          production_incharge_sig:
            String(slipForm.productionInchargeSig || '').trim() || null,
        });
        setIsSlipOpen(false);
        setFeedbackBanner({
          type: 'success',
          message: res.message || 'Mould breakdown updated successfully.',
        });
      } else if (slipMode === 'prod_signoff') {
        const startTimeStr = String(slipForm.startMouldTime || '').trim();
        const mouldStartIso =
          isProductionEngineerRole && startTimeStr
            ? startTimeStr.includes('T')
              ? startTimeStr
              : `${slipForm.breakdownDate || getTodayIso()}T${startTimeStr}:00`
            : undefined;

        const closePayload = {
          production_incharge_sig: String(
            slipForm.productionInchargeSig || user?.name || ''
          ).trim(),
        };
        if (mouldStartIso) {
          closePayload.mould_start_time = mouldStartIso;
        }

        const res = await closeMouldBreakdown(
          slipForm.mouldBreakdownId,
          closePayload
        );
        setIsSlipOpen(false);
        setFeedbackBanner({
          type: 'success',
          message: res.message || 'Mould breakdown signed off and closed.',
        });
      }

      await fetchBreakdowns();
    } catch (err) {
      setSlipError(
        extractMouldApiError(err, 'Failed to submit Breakdown Call Slip.')
      );
    } finally {
      setIsSubmittingSlip(false);
    }
  };

  // Soft-Delete
  const handleConfirmDelete = async () => {
    if (!deletingBreakdown || isDeleting) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      const res = await deleteMouldBreakdown(
        deletingBreakdown.mould_breakdown_id
      );
      setDeletingBreakdown(null);
      setFeedbackBanner({
        type: 'success',
        message: res.message || 'Mould breakdown deleted.',
      });
      await fetchBreakdowns();
      refreshLookups();
    } catch (err) {
      setDeleteError(
        extractMouldApiError(err, 'Failed to delete mould breakdown.')
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const slipModalTitle =
    slipMode === 'engineer_update'
      ? `Engineer Repair Update — ${slipForm.breakdownCode || ''}`
      : slipMode === 'prod_signoff'
        ? `Production Engineer Final Sign-Off — ${slipForm.breakdownCode || ''}`
        : slipMode === 'edit'
          ? `Edit Breakdown Call Slip — ${slipForm.breakdownCode || ''}`
          : slipMode === 'view'
            ? `Breakdown Call Slip — ${slipForm.breakdownCode || ''}`
            : 'Breakdown Call Slip';

  const slipModalSubtitle =
    slipMode === 'engineer_update'
      ? 'Step 2 • Fill Attended By, Corrective Action, Root Cause, Preventive Action, Spare Parts Used, Hand Over Date/Time & Maintenance Signature'
      : slipMode === 'prod_signoff'
        ? 'Step 3 • Verify repair details, enter Start Mould Time (Production Engineer) & confirm Production Incharge Signature'
        : 'DO.NO- STD / TR / F07 • Official Mould Breakdown Call Slip';

  return (
    <div className="space-y-5">
      {/* Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`rounded-2xl border px-5 py-3 flex items-center justify-between gap-3 text-xs font-semibold ${
            feedbackBanner.type === 'error'
              ? 'bg-[#feeceb] border-red-200 text-[#b91c1c]'
              : 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedbackBanner.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{feedbackBanner.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-xs font-bold opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Load Error Banner */}
      {loadError && (
        <div className="rounded-2xl border border-red-200 bg-[#feeceb] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold text-[#b91c1c]">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </span>
          <button
            type="button"
            onClick={() => fetchBreakdowns()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 hover:bg-red-50 text-[#b91c1c] text-xs font-bold transition-colors cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Total Breakdowns
            </p>
            <p className="text-2xl font-extrabold text-[#0f172a] mt-1">
              {isLoading ? '—' : kpis.total}
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#ecfdf5] text-[#059669] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Pending Repair
            </p>
            <p className="text-2xl font-extrabold text-[#c2410c] mt-1">
              {isLoading ? '—' : kpis.pendingUpdate}
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#fff7ed] text-[#c2410c] flex items-center justify-center shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Pending RCA (&gt;{MOULD_MINOR_THRESHOLD_MINUTES}m)
            </p>
            <p className="text-2xl font-extrabold text-[#b91c1c] mt-1">
              {isLoading ? '—' : kpis.pendingRca}
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#fef2f2] text-[#b91c1c] flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Closed
            </p>
            <p className="text-2xl font-extrabold text-[#047857] mt-1">
              {isLoading ? '—' : kpis.closed}
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#ecfdf5] text-[#047857] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>
      </section>

      {/* Main Breakdown Table Card */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Mould Breakdown Management
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                3-Stage Breakdown Call Slip workflow (Report → Repair &amp;{' '}
                {MOULD_MINOR_THRESHOLD_MINUTES}-Min Rule → Sign-off / RCA
                Closure)
              </p>
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-2.5 shrink-0">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#059669] hover:text-[#059669] text-[#334155] text-xs font-bold transition-all cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fetchBreakdowns()}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#059669] hover:text-[#059669] disabled:opacity-60 text-[#334155] text-xs font-bold transition-all cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
              {canOpenRca && (
                <button
                  type="button"
                  onClick={() => navigate('/moulds/breakdowns/rca')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#ecfdf5] hover:bg-[#059669] text-[#059669] hover:text-white text-xs font-bold transition-all cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>RCA Management</span>
                </button>
              )}
              {canCreateBreakdown && (
                <button
                  type="button"
                  onClick={handleOpenCreateSlip}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold shadow-[0_6px_16px_rgba(5,150,105,0.22)] transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Breakdown</span>
                </button>
              )}
            </div>
          </div>

          {/* Search & Filter Row */}
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 pt-1">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search code, Part No, Mould Name, problem..."
              className="w-full lg:w-80"
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by Status"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#059669] cursor-pointer"
            >
              <option value="">All Statuses</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by Category"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#059669] cursor-pointer"
            >
              <option value="">All Categories</option>
              <option value="Minor">
                Minor (&le; {MOULD_MINOR_THRESHOLD_MINUTES}m)
              </option>
              <option value="Major">
                Major (&gt; {MOULD_MINOR_THRESHOLD_MINUTES}m)
              </option>
            </select>

            <select
              value={requiresRcaFilter}
              onChange={(e) => setRequiresRcaFilter(e.target.value)}
              aria-label="Filter by RCA Requirement"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#059669] cursor-pointer"
            >
              <option value="">RCA: All</option>
              <option value="true">Requires RCA</option>
              <option value="false">No RCA Required</option>
            </select>
          </div>
        </div>

        {/* Table (Exact 10-column Maintenance parity) */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                <th className="py-3.5 px-4 whitespace-nowrap">Breakdown ID</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Mould ID</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Mould Name</th>
                <th className="py-3.5 px-4 whitespace-nowrap">
                  Reported Date &amp; Time
                </th>
                <th className="py-3.5 px-4 whitespace-nowrap">
                  Attended Engineer
                </th>
                <th className="py-3.5 px-4 whitespace-nowrap">Downtime</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Handover Time</th>
                <th className="py-3.5 px-4 whitespace-nowrap">
                  Mould Start Time
                </th>
                <th className="py-3.5 px-4 whitespace-nowrap">Status</th>
                <th className="py-3.5 px-4 text-right whitespace-nowrap">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-xs">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={10}
                    className="py-12 px-5 text-center text-xs font-semibold text-[#64748b]"
                  >
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#059669]" />
                      <span>Loading mould breakdowns...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedBreakdowns.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    className="py-12 px-5 text-center text-xs font-semibold text-[#64748b]"
                  >
                    {hasActiveFilters
                      ? 'No mould breakdowns match the current filters.'
                      : 'No mould breakdowns recorded yet.'}
                  </td>
                </tr>
              ) : (
                paginatedBreakdowns.map((b) => {
                  const linkedRca =
                    rcaByBreakdownId[b.mould_breakdown_id] || null;
                  const effectiveRcaId =
                    b.mould_rca_id || linkedRca?.mouldRcaId || null;
                  const effectiveRcaStatus =
                    b.rcaStatus || linkedRca?.status || null;
                  const isMajor =
                    Boolean(b.requires_rca) ||
                    b.category === 'Major' ||
                    (b.downtime_minutes !== null &&
                      b.downtime_minutes > MOULD_MINOR_THRESHOLD_MINUTES);
                  const isAwaitingEngineer =
                    b.status === 'Pending Engineer Update';
                  const isRcaClosed =
                    String(effectiveRcaStatus || '')
                      .trim()
                      .toUpperCase() === 'CLOSED' ||
                    (isMajor && b.status === 'Pending Prod Eng Sign-off');
                  const isAwaitingSignoffStatus =
                    b.status === 'Pending Prod Eng Sign-off' ||
                    b.status === 'Pending Admin Approval';
                  const canProdSignOff =
                    isAwaitingSignoffStatus && (!isMajor || isRcaClosed);
                  const isWaitingForRcaClosure =
                    isMajor &&
                    !isRcaClosed &&
                    b.status !== 'Closed' &&
                    !isAwaitingEngineer;

                  return (
                  <tr
                    key={b.mould_breakdown_id}
                    className={`transition-colors ${
                      isMajor
                        ? 'bg-[#feeceb]/35 hover:bg-[#feeceb]/55'
                        : 'hover:bg-[#f8fafc]'
                    }`}
                  >
                    <td className="py-3.5 px-4 font-bold text-[#059669] whitespace-nowrap">
                      {b.breakdown_code}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-bold text-[#0f172a]">
                        {b.part_no || `Mould #${b.mould_id}`}
                      </div>
                      <div className="text-[10px] font-semibold text-[#64748b]">
                        ID #{b.mould_id ?? '—'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div
                        className="font-bold text-[#0f172a] whitespace-nowrap"
                        title={b.mould_name || ''}
                      >
                        {b.mould_name || '—'}
                      </div>
                      {b.problemDescription && (
                        <p
                          className="text-[11px] font-medium text-[#475569] whitespace-nowrap truncate max-w-[260px] mt-0.5"
                          title={b.problemDescription}
                        >
                          {b.problemDescription}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-[#334155]">
                        {b.raisedAt
                          ? formatShortDateTime(b.raisedAt)
                          : b.breakdownDate || '—'}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold ${getPriorityBadgeStyle(b.priority)}`}
                        >
                          {b.priority}
                        </span>
                        {b.shift && (
                          <span className="text-[10px] font-medium text-[#64748b]">
                            {b.shift}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-[#0f172a]">
                        {b.attendedBy || '—'}
                      </div>
                      {b.complainBy && (
                        <div className="text-[10px] text-[#64748b]">
                          Reported by: {b.complainBy}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {b.downtime_minutes !== null ? (
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1 font-bold text-[#0f172a]">
                            <Clock className="w-3.5 h-3.5 text-[#64748b]" />
                            <span>{b.downtime_minutes} min</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                b.category === 'Major'
                                  ? 'bg-[#fee2e2] text-[#b91c1c]'
                                  : 'bg-[#ecfdf5] text-[#059669]'
                              }`}
                            >
                              {b.category}
                            </span>
                            {b.requires_rca && (
                              <span className="inline-flex px-2 py-0.5 rounded-md bg-[#fef2f2] border border-[#fecaca] text-[#b91c1c] text-[10px] font-bold">
                                RCA Req
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[#94a3b8]">Pending</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-[#475569] font-medium">
                      {formatShortDateTime(b.handoverAt)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-[#475569] font-medium">
                      {formatShortDateTime(b.actualRepairCompletionTime)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-lg border text-[11px] font-bold ${getStatusBadgeStyle(b.status)}`}
                      >
                        {b.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {canResolve && isAwaitingEngineer && (
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenStageSlip(b, 'engineer_update')
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#e8f8ef] hover:bg-[#15803d] text-[#15803d] hover:text-white text-xs font-bold transition-all cursor-pointer"
                          >
                            <Wrench className="w-3.5 h-3.5" />
                            <span>Update Slip</span>
                          </button>
                        )}

                        {canProdSignoffRole && canProdSignOff && (
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenStageSlip(b, 'prod_signoff')
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#fef3c7] hover:bg-[#d97706] text-[#b45309] hover:text-white text-xs font-bold transition-all cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Sign Off Slip</span>
                          </button>
                        )}

                        {canProdSignoffRole && isWaitingForRcaClosure && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f1f5f9] text-[#64748b] text-[11px] font-bold">
                            <Lock className="w-3 h-3" />
                            <span>Waiting for RCA Closure</span>
                          </span>
                        )}

                        {b.status !== 'Closed' &&
                          canOpenRca &&
                          isMajor &&
                          !isAwaitingEngineer && (
                            <button
                              type="button"
                              onClick={() =>
                                navigate(
                                  `/moulds/breakdowns/rca?breakdownId=${encodeURIComponent(b.mould_breakdown_id)}`
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white text-xs font-bold transition-all cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>
                                {effectiveRcaId ? 'Open RCA' : 'Fill RCA'}
                              </span>
                            </button>
                          )}

                        <button
                          type="button"
                          onClick={() => handleOpenStageSlip(b, 'view')}
                          title="View / Print Breakdown Call Slip (STD/TR/F07)"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#ecfdf5] hover:bg-[#059669] text-[#059669] hover:text-white text-xs font-bold transition-all cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Slip</span>
                        </button>

                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenStageSlip(b, 'edit')}
                              title="Edit Breakdown Call Slip"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f3f6fb] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError('');
                                setDeletingBreakdown(b);
                              }}
                              title="Delete Breakdown"
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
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

      {/* Single Unified Breakdown Call Slip Sheet (Stage 1 Create, Stage 2 Engineer Repair, Stage 3 Prod Eng Sign-off, & View/Print) */}
      <Modal
        isOpen={isSlipOpen}
        onClose={() => !isSubmittingSlip && setIsSlipOpen(false)}
        title={slipModalTitle}
        subtitle={slipModalSubtitle}
        maxWidth="max-w-6xl"
        scrollable
      >
        <form
          onSubmit={handleSlipSubmit}
          className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs"
        >
          <MouldBreakdownCallSlip
            value={slipForm}
            onChange={(next) => {
              setSlipError('');
              setSlipForm(next);
            }}
            moulds={moulds}
            spareParts={mouldSpareParts}
            mode={slipMode}
            role={activeRole || ''}
            disabled={isSubmittingSlip || slipMode === 'view'}
          />

          {slipError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{slipError}</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9] print:hidden">
            <button
              type="button"
              disabled={isSubmittingSlip}
              onClick={() => setIsSlipOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer disabled:opacity-60"
            >
              {slipMode === 'view' ? 'Close' : 'Cancel'}
            </button>

            {slipMode === 'view' ? (
              <>
                {slipForm.requiresRca &&
                  canOpenRca &&
                  slipForm.status !== 'Closed' && (
                    <button
                      type="button"
                      onClick={() => {
                        const targetId = slipForm.mouldBreakdownId;
                        setIsSlipOpen(false);
                        navigate(
                          `/moulds/breakdowns/rca?breakdownId=${encodeURIComponent(targetId)}`
                        );
                      }}
                      className="px-4 py-2 rounded-xl bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white font-bold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>
                        {slipForm.mouldRcaId
                          ? isAdmin
                            ? 'Approve / View RCA'
                            : 'Open RCA'
                          : 'Fill RCA'}
                      </span>
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-bold shadow-[0_6px_16px_rgba(5,150,105,0.22)] cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Call Slip</span>
                </button>
              </>
            ) : (
              <button
                type="submit"
                disabled={isSubmittingSlip}
                className="px-5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-bold shadow-[0_6px_16px_rgba(5,150,105,0.22)] cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {isSubmittingSlip && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>
                  {isSubmittingSlip
                    ? 'Saving...'
                    : slipMode === 'engineer_update'
                      ? 'Submit Repair Update'
                      : slipMode === 'prod_signoff'
                        ? 'Confirm Production Sign-Off'
                        : slipMode === 'edit'
                          ? 'Save Call Slip Changes'
                          : 'Submit Breakdown Call Slip'}
                </span>
              </button>
            )}
          </div>
        </form>
      </Modal>

      {/* Soft-Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingBreakdown)}
        onClose={() => !isDeleting && setDeletingBreakdown(null)}
        title="Delete Mould Breakdown"
        subtitle="Soft-delete breakdown record (is_active = 0) & restore deducted spare parts"
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-4">
          {deleteError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-xs font-semibold text-[#b91c1c] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{deleteError}</span>
            </div>
          )}

          <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
            Are you sure you want to delete breakdown{' '}
            <strong className="text-[#0f172a]">
              {deletingBreakdown?.breakdown_code} (
              {deletingBreakdown?.mouldLabel})
            </strong>
            ?
          </p>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setDeletingBreakdown(null)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] bg-white hover:bg-[#f8fafc] text-[#475569] text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isDeleting ? 'Deleting...' : 'Delete Breakdown'}</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default MouldBreakdownManagement;
