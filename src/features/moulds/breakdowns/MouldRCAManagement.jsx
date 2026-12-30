import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Loader2,
  Lock,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import Modal from '../../../components/common/Modal';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { useAuth } from '../../../context/AuthContext';
import { usePagination } from '../../../hooks/usePagination';
import { listMoulds } from '../services/mouldsApi';
import {
  approveMouldRCA,
  createMouldRCA,
  deleteMouldRCA,
  extractMouldApiError,
  getMouldBreakdownById,
  getMouldRCAByBreakdown,
  getMouldRCAById,
  listMouldRCAs,
  MOULD_MINOR_THRESHOLD_MINUTES,
  rejectMouldRCA,
  submitMouldRCA,
  updateMouldRCA,
  uploadMouldRCAImage,
  verifyMouldRCA,
} from '../services/mouldBreakdownsApi';
import MouldProblemAnalysisSheet from './MouldProblemAnalysisSheet';
import {
  buildMouldSheetFromRca,
  createDefaultMouldProblemAnalysisSheet,
  sheetToMouldRcaPayload,
} from './mouldProblemAnalysisSheetData';

const RCA_STATUSES = ['DRAFT', 'PENDING_REVIEW', 'OPEN', 'REJECTED', 'CLOSED'];
const ADMIN_RCA_STATUSES = ['PENDING_REVIEW', 'OPEN', 'REJECTED', 'CLOSED'];

const getRcaStatusStyle = (status) => {
  switch (status) {
    case 'DRAFT':
      return 'bg-[#f8fafc] border-[#cbd5e1] text-[#475569]';
    case 'PENDING_REVIEW':
      return 'bg-[#fff7ed] border-[#fed7aa] text-[#c2410c]';
    case 'OPEN':
      return 'bg-[#eef4ff] border-[#c7d7fe] text-[#0c1bd6]';
    case 'REJECTED':
      return 'bg-[#fef2f2] border-[#fecaca] text-[#b91c1c]';
    case 'CLOSED':
      return 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]';
    default:
      return 'bg-[#f8fafc] border-[#e2e8f0] text-[#475569]';
  }
};

const MouldRCAManagement = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, activeRole, hasPermission } = useAuth();

  const normalizedRole = String(activeRole || user?.role || '')
    .trim()
    .toLowerCase();
  const isAdmin =
    normalizedRole === 'admin' ||
    hasPermission('admin.manage_users') ||
    hasPermission('admin.manage_roles');
  const isProductionEngineerRole = normalizedRole === 'production engineer';
  const isAdminView = isAdmin || hasPermission('breakdowns.close');
  const canEditRca = isAdmin || hasPermission('breakdowns.submit_rca');
  const canReviewRca = isAdmin || hasPermission('breakdowns.close');

  const breakdownIdParam = searchParams.get('breakdownId');
  const rcaIdParam = searchParams.get('rcaId');
  const isDeepLinkMode = Boolean(breakdownIdParam || rcaIdParam);

  // Queue state
  const [rcas, setRcas] = useState([]);
  const [moulds, setMoulds] = useState([]);
  const [isLoading, setIsLoading] = useState(!isDeepLinkMode);
  const [loadError, setLoadError] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [mouldFilter, setMouldFilter] = useState('');

  // Problem Analysis Sheet (STD/QA/F13) Editor state
  const [activeMeta, setActiveMeta] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [pendingPhotoFile, setPendingPhotoFile] = useState(null);
  const [isLoadingSheet, setIsLoadingSheet] = useState(isDeepLinkMode);
  const [sheetError, setSheetError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  // Reject Modal state
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectError, setRejectError] = useState('');

  // Admin Soft-Delete RCA Modal state
  const [deletingRca, setDeletingRca] = useState(null);
  const [isDeletingRca, setIsDeletingRca] = useState(false);
  const [deleteRcaError, setDeleteRcaError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchQueue = useCallback(
    async ({ signal } = {}) => {
      setIsLoading(true);
      setLoadError('');
      try {
        const rcaRes = await listMouldRCAs({
          search: debouncedSearch,
          status: statusFilter,
          mouldId: mouldFilter,
          page: 1,
          pageSize: 200,
          signal,
        });
        if (!signal?.aborted) {
          setRcas(rcaRes.items);
        }
      } catch (err) {
        if (err?.isAborted || err?.name === 'AbortError' || signal?.aborted) {
          return;
        }
        setLoadError(
          extractMouldApiError(
            err,
            'Unable to load Mould RCAs from the server.'
          )
        );
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [debouncedSearch, statusFilter, mouldFilter]
  );

  // Load moulds for filter dropdown
  useEffect(() => {
    const controller = new AbortController();
    let isMounted = true;
    (async () => {
      try {
        const res = await listMoulds({
          page: 1,
          pageSize: 500,
          signal: controller.signal,
        });
        if (isMounted && !controller.signal.aborted) {
          setMoulds(res.items);
        }
      } catch {
        // Non-blocking
      }
    })();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, []);

  // Load RCA queue when not deep-linked
  useEffect(() => {
    if (isDeepLinkMode) return undefined;
    const controller = new AbortController();
    let isMounted = true;
    (async () => {
      try {
        const rcaRes = await listMouldRCAs({
          search: debouncedSearch,
          status: statusFilter,
          mouldId: mouldFilter,
          page: 1,
          pageSize: 200,
          signal: controller.signal,
        });
        if (!isMounted || controller.signal.aborted) return;
        setRcas(rcaRes.items);
        setLoadError('');
      } catch (err) {
        if (
          err?.isAborted ||
          err?.name === 'AbortError' ||
          controller.signal.aborted
        ) {
          return;
        }
        if (isMounted) {
          setLoadError(
            extractMouldApiError(
              err,
              'Unable to load Mould RCAs from the server.'
            )
          );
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
  }, [isDeepLinkMode, debouncedSearch, statusFilter, mouldFilter]);

  const openSheetState = (rca, breakdown = null) => {
    setPendingPhotoFile(null);
    setFieldErrors({});
    setSheetError('');
    if (rca) {
      setActiveMeta({
        rcaId: rca.mouldRcaId,
        rcaCode: rca.rcaCode || '',
        mouldBreakdownId:
          rca.mouldBreakdownId ?? breakdown?.mouldBreakdownId ?? null,
        breakdownCode: rca.breakdownCode || breakdown?.breakdownCode || '',
        mouldId: rca.mouldId ?? breakdown?.mouldId ?? null,
        mouldLabel: breakdown?.mouldLabel || rca.mouldLabel || '',
        downtimeMinutes: breakdown?.downtimeMinutes ?? null,
        problemDescription:
          breakdown?.problemDescription || rca.problemDescription || '',
        status: rca.status || 'DRAFT',
        rejectionReason: rca.rejectionReason || '',
        adminRemarks: rca.adminRemarks || '',
      });
      setSheet(buildMouldSheetFromRca(rca, breakdown));
    } else if (breakdown) {
      setActiveMeta({
        rcaId: null,
        rcaCode: '',
        mouldBreakdownId: breakdown.mouldBreakdownId ?? breakdown.id,
        breakdownCode: breakdown.breakdownCode || '',
        mouldId: breakdown.mouldId ?? null,
        mouldLabel: breakdown.mouldLabel || '',
        downtimeMinutes: breakdown.downtimeMinutes ?? null,
        problemDescription: breakdown.problemDescription || '',
        status: 'DRAFT',
        rejectionReason: '',
        adminRemarks: '',
      });
      setSheet(createDefaultMouldProblemAnalysisSheet(breakdown));
    }
  };

  // Direct deep-link via ?breakdownId= or ?rcaId= -> opens Problem Analysis Sheet immediately
  useEffect(() => {
    if (!breakdownIdParam && !rcaIdParam) return undefined;
    const controller = new AbortController();
    let isMounted = true;

    (async () => {
      setIsLoadingSheet(true);
      setSheetError('');
      try {
        if (rcaIdParam) {
          const foundRca = await getMouldRCAById(rcaIdParam, {
            signal: controller.signal,
          });
          let parentBd = null;
          if (foundRca?.mouldBreakdownId) {
            try {
              parentBd = await getMouldBreakdownById(
                foundRca.mouldBreakdownId,
                { signal: controller.signal }
              );
            } catch {
              // Non-blocking
            }
          }
          if (isMounted && !controller.signal.aborted && foundRca) {
            openSheetState(foundRca, parentBd);
          }
        } else if (breakdownIdParam) {
          const [bdResult, rcaResult] = await Promise.allSettled([
            getMouldBreakdownById(breakdownIdParam, {
              signal: controller.signal,
            }),
            getMouldRCAByBreakdown(breakdownIdParam, {
              signal: controller.signal,
            }),
          ]);
          if (!isMounted || controller.signal.aborted) return;

          const parentBd =
            bdResult.status === 'fulfilled' ? bdResult.value : null;
          const existingRca =
            rcaResult.status === 'fulfilled' ? rcaResult.value : null;

          if (existingRca) {
            openSheetState(existingRca, parentBd);
          } else if (parentBd) {
            openSheetState(null, parentBd);
          } else {
            setLoadError(
              extractMouldApiError(
                bdResult.reason,
                'Unable to load the selected Mould breakdown for RCA.'
              )
            );
          }
        }
      } catch (err) {
        if (
          err?.isAborted ||
          err?.name === 'AbortError' ||
          controller.signal.aborted
        ) {
          return;
        }
        if (isMounted) {
          setLoadError(
            extractMouldApiError(err, 'Unable to open Problem Analysis Sheet.')
          );
        }
      } finally {
        if (isMounted && !controller.signal.aborted) {
          setIsLoadingSheet(false);
        }
      }
    })();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [breakdownIdParam, rcaIdParam]);

  const handleOpenExistingRca = async (rcaRow) => {
    setIsLoadingSheet(true);
    setSheetError('');
    try {
      const [freshRcaRes, bdRes] = await Promise.allSettled([
        getMouldRCAById(rcaRow.mouldRcaId),
        rcaRow.mouldBreakdownId
          ? getMouldBreakdownById(rcaRow.mouldBreakdownId)
          : Promise.resolve(null),
      ]);
      const freshRca =
        freshRcaRes.status === 'fulfilled' && freshRcaRes.value
          ? freshRcaRes.value
          : rcaRow;
      const parentBd = bdRes.status === 'fulfilled' ? bdRes.value : null;
      openSheetState(freshRca, parentBd);
    } catch {
      openSheetState(rcaRow, null);
    } finally {
      setIsLoadingSheet(false);
    }
  };

  const handleBackToQueue = () => {
    setActiveMeta(null);
    setSheet(null);
    setPendingPhotoFile(null);
    setSheetError('');
    setFieldErrors({});
    if (breakdownIdParam || rcaIdParam) {
      setSearchParams({}, { replace: true });
    }
    fetchQueue();
  };

  const handleSheetChange = (nextOrUpdater) => {
    setSheet((prev) => {
      const updated =
        typeof nextOrUpdater === 'function'
          ? nextOrUpdater(prev)
          : nextOrUpdater;
      if (String(updated?.teamMembers || '').trim()) {
        setFieldErrors((fe) =>
          fe.teamMembers ? { ...fe, teamMembers: '' } : fe
        );
      }
      if (updated?.photoLeftUrl || updated?.photoRightUrl) {
        setFieldErrors((fe) => (fe.photo ? { ...fe, photo: '' } : fe));
      }
      return updated;
    });
  };

  const handlePhotoFileSelect = async (file) => {
    if (!file) {
      setPendingPhotoFile(null);
      return;
    }
    setFieldErrors((fe) => (fe.photo ? { ...fe, photo: '' } : fe));

    if (activeMeta?.rcaId) {
      setIsUploadingPhoto(true);
      setSheetError('');
      try {
        const res = await uploadMouldRCAImage(activeMeta.rcaId, file);
        if (res.imageUrl) {
          setSheet((prev) =>
            prev ? { ...prev, photoLeftUrl: res.imageUrl } : prev
          );
        }
        setPendingPhotoFile(null);
        setFeedbackBanner({
          type: 'success',
          message: res.message || 'Problem sketch/photo uploaded.',
        });
      } catch (err) {
        setSheetError(extractMouldApiError(err, 'Failed to upload image.'));
      } finally {
        setIsUploadingPhoto(false);
      }
      return;
    }

    setPendingPhotoFile(file);
  };

  const handleSaveDraft = async () => {
    if (!activeMeta || !sheet || isSaving) return;
    if (!String(activeMeta.problemDescription || sheet.problemDescription || '').trim()) {
      setSheetError('Problem description is missing on the linked breakdown.');
      return;
    }

    setIsSaving(true);
    setSheetError('');
    try {
      const payload = sheetToMouldRcaPayload(
        {
          ...sheet,
          problemDescription:
            activeMeta.problemDescription || sheet.problemDescription,
        },
        activeMeta.mouldBreakdownId,
        'DRAFT'
      );
      const res = activeMeta.rcaId
        ? await updateMouldRCA(activeMeta.rcaId, payload)
        : await createMouldRCA(payload);

      let latestRca = res.rca;
      if (pendingPhotoFile && latestRca?.mouldRcaId) {
        setIsUploadingPhoto(true);
        try {
          const uploadRes = await uploadMouldRCAImage(
            latestRca.mouldRcaId,
            pendingPhotoFile
          );
          if (uploadRes.imageUrl) {
            latestRca = { ...latestRca, problemImageUrl: uploadRes.imageUrl };
          }
          setPendingPhotoFile(null);
        } finally {
          setIsUploadingPhoto(false);
        }
      }

      if (latestRca) {
        openSheetState(latestRca, {
          mouldBreakdownId: activeMeta.mouldBreakdownId,
          breakdownCode: activeMeta.breakdownCode,
          mouldId: activeMeta.mouldId,
          mouldLabel: activeMeta.mouldLabel,
          downtimeMinutes: activeMeta.downtimeMinutes,
          problemDescription: activeMeta.problemDescription,
        });
      }
      setFeedbackBanner({
        type: 'success',
        message: res.message || 'Mould RCA draft saved.',
      });
    } catch (err) {
      setSheetError(extractMouldApiError(err, 'Failed to save Mould RCA.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmitForReview = async () => {
    if (!activeMeta || !sheet || isSaving) return;

    const nextFieldErrors = {};
    const missingLabels = [];
    if (!String(sheet.teamMembers || '').trim()) {
      nextFieldErrors.teamMembers =
        'Team Members is required before submitting.';
      missingLabels.push('Team Members');
    }
    const hasPhoto = Boolean(
      pendingPhotoFile || sheet.photoLeftUrl || sheet.photoRightUrl
    );
    if (!hasPhoto) {
      nextFieldErrors.photo =
        'Problem Sketch / Photo is required before submitting.';
      missingLabels.push('Problem Sketch / Photo');
    }
    if (missingLabels.length > 0) {
      setFieldErrors(nextFieldErrors);
      setSheetError(
        `Please complete the required field(s) before submitting: ${missingLabels.join(' and ')}.`
      );
      return;
    }

    setIsSaving(true);
    setSheetError('');
    setFieldErrors({});
    try {
      const payload = sheetToMouldRcaPayload(
        {
          ...sheet,
          problemDescription:
            activeMeta.problemDescription || sheet.problemDescription,
        },
        activeMeta.mouldBreakdownId
      );
      let rcaId = activeMeta.rcaId;
      if (!rcaId) {
        const created = await createMouldRCA({ ...payload, status: 'DRAFT' });
        rcaId = created.rca?.mouldRcaId;
      } else {
        await updateMouldRCA(rcaId, payload);
      }

      if (pendingPhotoFile && rcaId) {
        setIsUploadingPhoto(true);
        try {
          await uploadMouldRCAImage(rcaId, pendingPhotoFile);
          setPendingPhotoFile(null);
        } finally {
          setIsUploadingPhoto(false);
        }
      }

      const submitted = await submitMouldRCA(rcaId, {});
      if (submitted.rca) {
        openSheetState(submitted.rca, {
          mouldBreakdownId: activeMeta.mouldBreakdownId,
          breakdownCode: activeMeta.breakdownCode,
          mouldId: activeMeta.mouldId,
          mouldLabel: activeMeta.mouldLabel,
          downtimeMinutes: activeMeta.downtimeMinutes,
          problemDescription: activeMeta.problemDescription,
        });
      }
      setFeedbackBanner({
        type: 'success',
        message:
          submitted.message || 'Mould RCA submitted for Admin review.',
      });
    } catch (err) {
      setSheetError(extractMouldApiError(err, 'Failed to submit Mould RCA.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleVerify = async () => {
    if (!activeMeta?.rcaId || isSaving) return;
    setIsSaving(true);
    setSheetError('');
    try {
      const res = await verifyMouldRCA(activeMeta.rcaId, {
        verified_by_name: user?.fullName || user?.name || null,
      });
      if (res.rca) {
        openSheetState(res.rca, {
          mouldBreakdownId: activeMeta.mouldBreakdownId,
          breakdownCode: activeMeta.breakdownCode,
          mouldId: activeMeta.mouldId,
          mouldLabel: activeMeta.mouldLabel,
          downtimeMinutes: activeMeta.downtimeMinutes,
          problemDescription: activeMeta.problemDescription,
        });
      }
      setFeedbackBanner({
        type: 'success',
        message: res.message || 'Mould RCA verified (OPEN).',
      });
    } catch (err) {
      setSheetError(extractMouldApiError(err, 'Failed to verify Mould RCA.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmReject = async () => {
    if (!activeMeta?.rcaId || isSaving) return;
    if (!rejectReason.trim()) {
      setRejectError('Please enter a rejection reason.');
      return;
    }
    setIsSaving(true);
    setRejectError('');
    try {
      const res = await rejectMouldRCA(activeMeta.rcaId, {
        rejection_reason: rejectReason.trim(),
        admin_remarks: rejectReason.trim(),
      });
      setIsRejectModalOpen(false);
      setRejectReason('');
      if (res.rca) {
        openSheetState(res.rca, {
          mouldBreakdownId: activeMeta.mouldBreakdownId,
          breakdownCode: activeMeta.breakdownCode,
          mouldId: activeMeta.mouldId,
          mouldLabel: activeMeta.mouldLabel,
          downtimeMinutes: activeMeta.downtimeMinutes,
          problemDescription: activeMeta.problemDescription,
        });
      }
      setFeedbackBanner({
        type: 'success',
        message: res.message || 'Mould RCA rejected and returned to Engineer.',
      });
    } catch (err) {
      setRejectError(extractMouldApiError(err, 'Failed to reject Mould RCA.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleApproveAndClose = async () => {
    if (!activeMeta?.rcaId || isSaving) return;
    setIsSaving(true);
    setSheetError('');
    try {
      const res = await approveMouldRCA(activeMeta.rcaId, {
        approved_by_name: user?.fullName || user?.name || null,
        admin_remarks: activeMeta.adminRemarks || null,
      });
      if (res.rca) {
        openSheetState(res.rca, {
          mouldBreakdownId: activeMeta.mouldBreakdownId,
          breakdownCode: activeMeta.breakdownCode,
          mouldId: activeMeta.mouldId,
          mouldLabel: activeMeta.mouldLabel,
          downtimeMinutes: activeMeta.downtimeMinutes,
          problemDescription: activeMeta.problemDescription,
        });
      }
      setFeedbackBanner({
        type: 'success',
        message:
          res.message ||
          'Mould RCA approved & closed. Production Engineer sign-off is now unlocked on the Breakdown Sheet.',
      });
    } catch (err) {
      setSheetError(extractMouldApiError(err, 'Failed to approve & close Mould RCA.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDeleteRca = async () => {
    if (!isAdmin || !deletingRca || isDeletingRca) return;
    setIsDeletingRca(true);
    setDeleteRcaError('');
    try {
      const res = await deleteMouldRCA(deletingRca.mouldRcaId);
      setDeletingRca(null);
      setFeedbackBanner({
        type: 'success',
        message: res.message || `Mould RCA ${deletingRca.rcaCode} deleted.`,
      });
      await fetchQueue();
    } catch (err) {
      setDeleteRcaError(
        extractMouldApiError(err, 'Failed to delete Mould RCA.')
      );
    } finally {
      setIsDeletingRca(false);
    }
  };

  const hasActiveFilters = Boolean(
    searchQuery.trim() || statusFilter || mouldFilter
  );

  const visibleRcas = useMemo(
    () => (isAdminView ? rcas.filter((r) => r.status !== 'DRAFT') : rcas),
    [isAdminView, rcas]
  );

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems: paginatedRcas,
    setCurrentPage,
  } = usePagination(
    visibleRcas,
    10,
    `${isAdminView}|${debouncedSearch}|${statusFilter}|${mouldFilter}`
  );

  // ============================================================================
  // LOADING STATE WHEN OPENING SHEET DIRECTLY FROM FILL RCA / OPEN RCA
  // ============================================================================
  if (isLoadingSheet && !sheet) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-10 text-center space-y-3 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
        <Loader2 className="w-6 h-6 animate-spin text-[#0c1bd6] mx-auto" />
        <p className="text-sm font-semibold text-[#64748b]">
          Loading Problem Analysis Sheet (STD/QA/F13)...
        </p>
      </div>
    );
  }

  // ============================================================================
  // EXACT MAINTENANCE PROBLEM ANALYSIS SHEET VIEW (STD/QA/F13)
  // ============================================================================
  if (activeMeta && sheet) {
    const currentStatus = activeMeta.status || 'DRAFT';
    const isEditorReadOnly =
      currentStatus === 'CLOSED' ||
      isProductionEngineerRole ||
      !canEditRca ||
      (!isAdmin &&
        (currentStatus === 'PENDING_REVIEW' || currentStatus === 'OPEN'));

    return (
      <div className="space-y-4">
        {feedbackBanner && (
          <div
            className={`print:hidden rounded-2xl border px-5 py-3 flex items-center justify-between gap-3 text-xs font-semibold ${
              feedbackBanner.type === 'error'
                ? 'bg-[#feeceb] border-red-200 text-[#b91c1c]'
                : 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
            }`}
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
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

        {/* Top Action Bar (Exact Maintenance RCAForm / RCAReportView Parity) */}
        <div className="print:hidden bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBackToQueue}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#d6deeb] bg-white hover:border-[#0c1bd6] hover:text-[#0c1bd6] text-[#334155] text-xs font-bold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>RCA Queue</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/moulds/breakdowns')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#d6deeb] bg-[#f8fafc] hover:border-[#0c1bd6] hover:text-[#0c1bd6] text-[#334155] text-xs font-bold cursor-pointer"
            >
              <span>Breakdowns</span>
            </button>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-extrabold text-[#0f172a]">
                  {activeMeta.rcaCode || 'Problem Analysis Sheet (STD/QA/F13)'}
                </h3>
                <span
                  className={`inline-flex px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${getRcaStatusStyle(currentStatus)}`}
                >
                  {currentStatus}
                </span>
                {activeMeta.downtimeMinutes !== null && (
                  <span className="inline-flex px-2 py-0.5 rounded-md bg-[#fee2e2] text-[#b91c1c] text-[10.5px] font-extrabold">
                    {activeMeta.downtimeMinutes} min (&gt;{' '}
                    {MOULD_MINOR_THRESHOLD_MINUTES}m Major)
                  </span>
                )}
              </div>
              <p className="text-[11px] font-medium text-[#64748b] mt-0.5">
                {activeMeta.breakdownCode ? `${activeMeta.breakdownCode} • ` : ''}
                {activeMeta.mouldLabel || `Mould #${activeMeta.mouldId ?? '—'}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isEditorReadOnly && !canReviewRca && (
              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#f1f5f9] text-[#64748b] text-xs font-bold">
                <Lock className="w-3.5 h-3.5" />
                <span>Read-Only</span>
              </span>
            )}

            {!isEditorReadOnly && (
              <button
                type="button"
                disabled={isSaving}
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#d6deeb] bg-white hover:border-[#0c1bd6] hover:text-[#0c1bd6] disabled:opacity-60 text-[#334155] text-xs font-bold cursor-pointer"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>Save Draft</span>
              </button>
            )}

            {!isEditorReadOnly &&
              (currentStatus === 'DRAFT' || currentStatus === 'REJECTED') && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSubmitForReview}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] disabled:opacity-60 text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Submit for Review</span>
                </button>
              )}

            {canReviewRca &&
              activeMeta.rcaId &&
              currentStatus === 'PENDING_REVIEW' && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleVerify}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verify (Open)</span>
                </button>
              )}

            {canReviewRca &&
              activeMeta.rcaId &&
              (currentStatus === 'PENDING_REVIEW' ||
                currentStatus === 'OPEN') && (
                <>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => {
                      setRejectReason('');
                      setRejectError('');
                      setIsRejectModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#fecaca] bg-[#fff5f5] hover:bg-[#feeceb] disabled:opacity-60 text-[#b91c1c] text-xs font-bold cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleApproveAndClose}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065f46] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Approve &amp; Close RCA</span>
                  </button>
                </>
              )}

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f3f6fb] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {isProductionEngineerRole && currentStatus !== 'CLOSED' && (
          <div className="print:hidden rounded-2xl border border-[#c7d7fe] bg-[#eef4ff] px-5 py-3 text-xs font-semibold text-[#0c1bd6] flex items-center gap-2">
            <Lock className="w-4 h-4 shrink-0" />
            <span>
              Production Engineer view is read-only. Final Breakdown Sign-Off
              and Mould Start Time will unlock on the Breakdown Sheet once Admin
              approves &amp; closes this RCA.
            </span>
          </div>
        )}

        {currentStatus === 'REJECTED' && activeMeta.rejectionReason && (
          <div className="print:hidden rounded-2xl border border-red-200 bg-[#feeceb] px-5 py-3 text-xs font-semibold text-[#b91c1c] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              <strong>Rejected Reason:</strong> {activeMeta.rejectionReason}
            </span>
          </div>
        )}

        {sheetError && (
          <div className="print:hidden rounded-2xl border border-red-200 bg-[#feeceb] px-5 py-3 text-xs font-semibold text-[#b91c1c] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{sheetError}</span>
          </div>
        )}

        {/* Official Problem Analysis Sheet (STD/QA/F13) */}
        <section className="bg-white rounded-2xl border border-[#edf1f7] p-3 sm:p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] print:border-0 print:shadow-none print:p-0">
          <MouldProblemAnalysisSheet
            sheet={sheet}
            onChange={handleSheetChange}
            isReadOnly={isEditorReadOnly}
            onPhotoFileSelect={handlePhotoFileSelect}
            isUploadingPhoto={isUploadingPhoto}
            mouldName={activeMeta.mouldLabel}
            breakdownProblemDescription={activeMeta.problemDescription}
            validationErrors={fieldErrors}
          />
        </section>

        {/* Reject Reason Modal */}
        <Modal
          isOpen={isRejectModalOpen}
          onClose={() => !isSaving && setIsRejectModalOpen(false)}
          title="Reject Mould RCA"
          subtitle="Provide remarks so the Engineer can revise and resubmit"
          maxWidth="max-w-md"
        >
          <div className="p-6 space-y-4">
            {rejectError && (
              <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-xs font-semibold text-[#b91c1c] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{rejectError}</span>
              </div>
            )}
            <div>
              <label
                htmlFor="mrca-reject-reason"
                className="block text-xs font-bold text-[#334155] mb-1.5"
              >
                Rejection Reason <span className="text-red-500">*</span>
              </label>
              <textarea
                id="mrca-reject-reason"
                rows={3}
                disabled={isSaving}
                value={rejectReason}
                onChange={(e) => {
                  setRejectError('');
                  setRejectReason(e.target.value);
                }}
                placeholder="Explain what needs to be updated in the 5-Why / CAPA..."
                className="w-full p-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold text-[#0f172a]"
              />
            </div>
            <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsRejectModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#d6deeb] bg-white text-[#475569] text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={handleConfirmReject}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
              >
                {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Reject</span>
              </button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // ============================================================================
  // RCA QUEUE VIEW
  // ============================================================================
  return (
    <div className="space-y-5">
      {feedbackBanner && (
        <div
          className={`rounded-2xl border px-5 py-3 flex items-center justify-between gap-3 text-xs font-semibold ${
            feedbackBanner.type === 'error'
              ? 'bg-[#feeceb] border-red-200 text-[#b91c1c]'
              : 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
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

      {loadError && (
        <div className="rounded-2xl border border-red-200 bg-[#feeceb] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold text-[#b91c1c]">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </span>
          <button
            type="button"
            onClick={() => fetchQueue()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 hover:bg-red-50 text-[#b91c1c] text-xs font-bold cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Main RCA Queue Table (Exact Maintenance RCAManagement Parity) */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                {isAdminView ? 'RCA Reports' : 'RCA Action Plans'}
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                {isAdminView
                  ? 'Root Cause Analysis reports submitted for mould breakdowns.'
                  : `Root Cause Analysis reports for major (> ${MOULD_MINOR_THRESHOLD_MINUTES} min) mould breakdowns.`}
              </p>
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-2.5 shrink-0">
              <span className="px-3.5 py-1.5 rounded-full bg-[#eef4ff] text-[#0c1bd6] text-xs font-extrabold">
                Total Records: {visibleRcas.length}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setDebouncedSearch('');
                    setStatusFilter('');
                    setMouldFilter('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#0c1bd6] hover:text-[#0c1bd6] text-[#334155] text-xs font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fetchQueue()}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#0c1bd6] hover:text-[#0c1bd6] disabled:opacity-60 text-[#334155] text-xs font-bold cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 pt-1">
            <SearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search RCA ID, Breakdown ID, Part No, Mould Name..."
              className="w-full lg:w-80"
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter RCA by Status"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a]"
            >
              <option value="">All Status</option>
              {(isAdminView ? ADMIN_RCA_STATUSES : RCA_STATUSES).map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              value={mouldFilter}
              onChange={(e) => setMouldFilter(e.target.value)}
              aria-label="Filter RCA by Mould"
              className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] sm:max-w-xs"
            >
              <option value="">All Moulds</option>
              {moulds.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.partNo} — {m.mouldName} (#{m.id})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              {isAdminView ? (
                <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                  <th className="py-3.5 px-5 whitespace-nowrap">RCA ID</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">
                    Breakdown ID
                  </th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Mould ID</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Mould Name</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">
                    Breakdown Date
                  </th>
                  <th className="py-3.5 px-5 whitespace-nowrap">
                    Attended Engineer
                  </th>
                  <th className="py-3.5 px-5 whitespace-nowrap">RCA Status</th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              ) : (
                <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                  <th className="py-3.5 px-5 whitespace-nowrap">
                    Breakdown ID
                  </th>
                  <th className="py-3.5 px-5 whitespace-nowrap">
                    Mould Name / Part No
                  </th>
                  <th className="py-3.5 px-5 whitespace-nowrap">Start Time</th>
                  <th className="py-3.5 px-5 whitespace-nowrap">
                    Live / Final Downtime
                  </th>
                  <th className="py-3.5 px-5 whitespace-nowrap">
                    Engineer Update
                  </th>
                  <th className="py-3.5 px-5 whitespace-nowrap">RCA Status</th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              )}
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-xs">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={isAdminView ? 8 : 7}
                    className="py-12 px-5 text-center text-xs font-semibold text-[#64748b]"
                  >
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0c1bd6]" />
                      <span>Loading Mould RCAs...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedRcas.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdminView ? 8 : 7}
                    className="py-12 px-5 text-center text-xs font-semibold text-[#64748b]"
                  >
                    {hasActiveFilters
                      ? 'No Mould RCAs match the current filters.'
                      : isAdminView
                        ? 'Pending Engineer RCA submission — no submitted RCA reports yet.'
                        : 'No Mould RCAs created yet. Start an RCA from Breakdown Management via Fill RCA.'}
                  </td>
                </tr>
              ) : isAdminView ? (
                paginatedRcas.map((r) => (
                  <tr
                    key={r.mouldRcaId}
                    className="hover:bg-[#f8fafc] transition-colors"
                  >
                    <td className="py-3.5 px-5 font-bold text-[#0c1bd6] whitespace-nowrap">
                      {r.rcaCode}
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[#334155] whitespace-nowrap">
                      {r.breakdownCode || `#${r.mouldBreakdownId}`}
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <div className="font-bold text-[#0f172a]">
                        {r.partNo || `Mould #${r.mouldId ?? '—'}`}
                      </div>
                      <div className="text-[10px] font-semibold text-[#64748b]">
                        ID #{r.mouldId ?? '—'}
                      </div>
                    </td>
                    <td className="py-3.5 px-5 font-bold text-[#0f172a]">
                      {r.mouldName || '—'}
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap text-[#475569] font-semibold">
                      {r.dateOfOccurrence || '—'}
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap text-[#334155] font-semibold">
                      {r.preparedByName || r.teamMembers || '—'}
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-lg border text-[11px] font-bold ${getRcaStatusStyle(r.status)}`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenExistingRca(r)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#d6deeb] bg-white hover:border-[#0c1bd6] hover:bg-[#eef4ff] text-[#334155] hover:text-[#0c1bd6] text-[11px] font-bold cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>
                          {r.status === 'PENDING_REVIEW' || r.status === 'OPEN'
                            ? 'Review / Approve'
                            : 'View Report'}
                        </span>
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteRcaError('');
                            setDeletingRca(r);
                          }}
                          title={`Delete ${r.rcaCode}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#fecaca] bg-[#fff5f5] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                paginatedRcas.map((r) => {
                  const isEngineerReadOnlyRow =
                    r.status === 'PENDING_REVIEW' ||
                    r.status === 'OPEN' ||
                    r.status === 'CLOSED';
                  return (
                    <tr
                      key={r.mouldRcaId}
                      className="hover:bg-[#f8fafc] transition-colors"
                    >
                      <td className="py-3.5 px-5 font-bold text-[#0c1bd6] whitespace-nowrap">
                        {r.breakdownCode || `#${r.mouldBreakdownId}`}
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="font-bold text-[#0f172a]">
                          {r.mouldName || '—'}
                        </div>
                        <div className="text-[11px] font-semibold text-[#475569]">
                          {r.partNo || `Mould #${r.mouldId ?? '—'}`} (ID #
                          {r.mouldId ?? '—'})
                        </div>
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap text-[#475569] font-semibold">
                        {r.dateOfOccurrence || '—'}
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap font-bold text-[#b91c1c]">
                        &gt; {MOULD_MINOR_THRESHOLD_MINUTES} min (Major)
                      </td>
                      <td className="py-3.5 px-5 max-w-xs">
                        <p className="font-medium text-[#0f172a] line-clamp-2">
                          {r.problemDescription || '—'}
                        </p>
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-lg border text-[11px] font-bold ${getRcaStatusStyle(r.status)}`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleOpenExistingRca(r)}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                            isEngineerReadOnlyRow
                              ? 'border border-[#d6deeb] bg-[#f8fafc] hover:bg-[#e2e8f0] text-[#334155]'
                              : 'bg-[#0c1bd6] hover:bg-[#0915ad] text-white'
                          }`}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>
                            {isEngineerReadOnlyRow
                              ? 'View RCA'
                              : r.status === 'DRAFT'
                                ? 'Continue Draft'
                                : 'Fill RCA'}
                          </span>
                        </button>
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

      {/* Admin Soft-Delete Mould RCA Confirmation Modal */}
      <Modal
        isOpen={isAdmin && Boolean(deletingRca)}
        onClose={() => !isDeletingRca && setDeletingRca(null)}
        title="Delete Mould RCA Report"
        subtitle={deletingRca ? `RCA ID: ${deletingRca.rcaCode}` : ''}
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-4 text-xs">
          {deleteRcaError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-[#b91c1c] font-bold">
              {deleteRcaError}
            </div>
          )}
          <p className="text-[#334155] font-medium leading-relaxed">
            Are you sure you want to soft-delete Mould RCA report{' '}
            <strong className="text-[#0f172a]">{deletingRca?.rcaCode}</strong>{' '}
            (Breakdown{' '}
            <strong className="text-[#0c1bd6]">
              {deletingRca?.breakdownCode || `#${deletingRca?.mouldBreakdownId}`}
            </strong>
            )?
          </p>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isDeletingRca}
              onClick={() => setDeletingRca(null)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] cursor-pointer disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeletingRca}
              onClick={handleConfirmDeleteRca}
              className="px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isDeletingRca ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" />
              )}
              <span>{isDeletingRca ? 'Deleting...' : 'Delete RCA'}</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default MouldRCAManagement;
