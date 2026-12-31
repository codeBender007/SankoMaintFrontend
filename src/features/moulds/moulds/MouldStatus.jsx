import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Boxes,
  CheckCircle2,
  Edit3,
  Eye,
  FileSpreadsheet,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import Modal from '../../../components/common/Modal';
import SearchInput from '../../../components/common/SearchInput';
import TablePagination from '../../../components/common/TablePagination';
import { usePagination } from '../../../hooks/usePagination';
import {
  createMould,
  deleteAllMoulds,
  deleteMould,
  extractMouldApiError,
  getMouldById,
  listMoulds,
  updateMouldPut,
  uploadMouldsExcel,
} from '../services/mouldsApi';

const TABLE_COLUMNS = [
  { key: 'slNo', label: 'Sl. No', align: 'center' },
  { key: 'partNo', label: 'Part No', align: 'left' },
  { key: 'mouldName', label: 'Mould Name', align: 'left' },
  { key: 'pmCycleTarget', label: 'PM Cycle / Target', align: 'left' },
  { key: 'plasticRawMaterial', label: 'Plastic Raw Material', align: 'left' },
  { key: 'action', label: 'Action', align: 'center' },
];

const EMPTY_FORM = {
  partNo: '',
  mouldName: '',
  pmCycleTarget: '',
  plasticRawMaterial: '',
};

const UPLOAD_MODES = [
  { value: 'upsert', label: 'Upsert (Create new & update existing)' },
  { value: 'insert_only', label: 'Insert Only (Skip existing Part Nos)' },
  { value: 'update_existing', label: 'Update Existing Only' },
];

const MouldStatus = () => {
  const navigate = useNavigate();
  const [moulds, setMoulds] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [materialFilter, setMaterialFilter] = useState('');
  const [pmCycleFilter, setPmCycleFilter] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState(null);

  // Add / Edit Modal state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingMouldId, setEditingMouldId] = useState(null);
  const [isLoadingEditDetails, setIsLoadingEditDetails] = useState(false);
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const editFetchControllerRef = useRef(null);

  // Delete Confirmation Modal state
  const [deletingMould, setDeletingMould] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // Delete All Confirmation Modal state
  const [isDeleteAllModalOpen, setIsDeleteAllModalOpen] = useState(false);
  const [deleteAllConfirmText, setDeleteAllConfirmText] = useState('');
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [deleteAllError, setDeleteAllError] = useState('');

  // Upload Excel Modal state
  const fileInputRef = useRef(null);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadMode, setUploadMode] = useState('upsert');
  const [isUploadingExcel, setIsUploadingExcel] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadSummary, setUploadSummary] = useState(null);

  // Debounce server-side search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchMoulds = useCallback(
    async ({ search = debouncedSearch, signal } = {}) => {
      setIsLoading(true);
      setLoadError('');
      try {
        const result = await listMoulds({
          search,
          page: 1,
          pageSize: 500,
          signal,
        });
        if (!signal?.aborted) {
          setMoulds(result.items);
        }
      } catch (err) {
        if (err?.isAborted || err?.name === 'AbortError' || signal?.aborted) {
          return;
        }
        setLoadError(
          extractMouldApiError(
            err,
            'Unable to load moulds from the server. Please try again.'
          )
        );
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [debouncedSearch]
  );

  // Fetch live moulds on mount and whenever debouncedSearch changes
  useEffect(() => {
    const controller = new AbortController();
    let isMounted = true;

    (async () => {
      try {
        const result = await listMoulds({
          search: debouncedSearch,
          page: 1,
          pageSize: 500,
          signal: controller.signal,
        });
        if (isMounted && !controller.signal.aborted) {
          setMoulds(result.items);
          setLoadError('');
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
            extractMouldApiError(
              err,
              'Unable to load moulds from the server. Please try again.'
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
      if (editFetchControllerRef.current) {
        editFetchControllerRef.current.abort();
      }
    };
  }, [debouncedSearch]);

  const materialOptions = useMemo(
    () =>
      Array.from(
        new Set(
          moulds
            .map((m) => String(m.plasticRawMaterial || '').trim())
            .filter(Boolean)
        )
      ).sort(),
    [moulds]
  );

  const pmCycleOptions = useMemo(
    () =>
      Array.from(
        new Set(
          moulds
            .map((m) => String(m.pmCycleTarget || '').trim())
            .filter(Boolean)
        )
      ).sort(),
    [moulds]
  );

  const filteredMoulds = useMemo(() => {
    return moulds.filter((mould) => {
      if (materialFilter && mould.plasticRawMaterial !== materialFilter) {
        return false;
      }
      if (pmCycleFilter && mould.pmCycleTarget !== pmCycleFilter) {
        return false;
      }
      return true;
    });
  }, [moulds, materialFilter, pmCycleFilter]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || materialFilter || pmCycleFilter
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setDebouncedSearch('');
    setMaterialFilter('');
    setPmCycleFilter('');
    setFeedbackBanner(null);
  };

  const handleRefresh = () => {
    setFeedbackBanner(null);
    fetchMoulds({ search: debouncedSearch });
  };

  const {
    currentPage,
    totalPages,
    totalItems,
    startItem,
    endItem,
    paginatedItems: paginatedMoulds,
    setCurrentPage,
  } = usePagination(
    filteredMoulds,
    10,
    `${debouncedSearch}|${materialFilter}|${pmCycleFilter}`
  );

  // Add / Edit handlers
  const handleOpenAddModal = () => {
    if (editFetchControllerRef.current) {
      editFetchControllerRef.current.abort();
    }
    setEditingMouldId(null);
    setIsLoadingEditDetails(false);
    setFormData(EMPTY_FORM);
    setFormError('');
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = async (mould) => {
    if (editFetchControllerRef.current) {
      editFetchControllerRef.current.abort();
    }
    const controller = new AbortController();
    editFetchControllerRef.current = controller;

    setEditingMouldId(mould.id);
    setFormData({
      partNo: mould.partNo || '',
      mouldName: mould.mouldName || '',
      pmCycleTarget: mould.pmCycleTarget || '',
      plasticRawMaterial: mould.plasticRawMaterial || '',
    });
    setFormError('');
    setIsFormModalOpen(true);
    setIsLoadingEditDetails(true);

    try {
      const fresh = await getMouldById(mould.id, {
        signal: controller.signal,
      });
      if (!controller.signal.aborted && fresh) {
        setFormData({
          partNo: fresh.partNo || '',
          mouldName: fresh.mouldName || '',
          pmCycleTarget: fresh.pmCycleTarget || '',
          plasticRawMaterial: fresh.plasticRawMaterial || '',
        });
      }
    } catch (err) {
      if (
        err?.isAborted ||
        err?.name === 'AbortError' ||
        controller.signal.aborted
      ) {
        return;
      }
      // Safe fallback: keep the already-loaded row values in the form
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingEditDetails(false);
      }
    }
  };

  const handleCloseFormModal = () => {
    if (isSubmittingForm) return;
    if (editFetchControllerRef.current) {
      editFetchControllerRef.current.abort();
    }
    setIsFormModalOpen(false);
    setEditingMouldId(null);
    setIsLoadingEditDetails(false);
    setFormData(EMPTY_FORM);
    setFormError('');
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (isSubmittingForm) return;

    const partNo = formData.partNo.trim();
    const mouldName = formData.mouldName.trim();
    const pmCycleTarget = formData.pmCycleTarget.trim();
    const plasticRawMaterial = formData.plasticRawMaterial.trim();

    if (!partNo) {
      setFormError('Part No is required.');
      return;
    }
    if (!mouldName) {
      setFormError('Mould Name is required.');
      return;
    }
    if (!pmCycleTarget) {
      setFormError('PM Cycle / Target is required.');
      return;
    }
    if (!plasticRawMaterial) {
      setFormError('Plastic Raw Material is required.');
      return;
    }

    setIsSubmittingForm(true);
    setFormError('');

    try {
      if (editingMouldId !== null) {
        await updateMouldPut(editingMouldId, {
          partNo,
          mouldName,
          pmCycleTarget,
          plasticRawMaterial,
        });
        setFeedbackBanner({
          type: 'success',
          message: `Mould "${partNo} — ${mouldName}" updated successfully.`,
        });
      } else {
        await createMould({
          partNo,
          mouldName,
          pmCycleTarget,
          plasticRawMaterial,
        });
        setFeedbackBanner({
          type: 'success',
          message: `Mould "${partNo} — ${mouldName}" added successfully.`,
        });
      }

      setIsFormModalOpen(false);
      setEditingMouldId(null);
      setIsLoadingEditDetails(false);
      setFormData(EMPTY_FORM);
      setFormError('');

      await fetchMoulds({ search: debouncedSearch });
    } catch (err) {
      setFormError(
        extractMouldApiError(
          err,
          editingMouldId !== null
            ? 'Failed to update mould. Please try again.'
            : 'Failed to create mould. Please try again.'
        )
      );
    } finally {
      setIsSubmittingForm(false);
    }
  };

  // Delete handlers
  const handleOpenDeleteModal = (mould) => {
    setDeleteError('');
    setDeletingMould(mould);
  };

  const handleCloseDeleteModal = () => {
    if (isDeleting) return;
    setDeletingMould(null);
    setDeleteError('');
  };

  const handleConfirmDelete = async () => {
    if (!deletingMould || isDeleting) return;

    const target = deletingMould;
    setIsDeleting(true);
    setDeleteError('');

    try {
      await deleteMould(target.id);
      setDeletingMould(null);
      setFeedbackBanner({
        type: 'success',
        message: `Mould "${target.partNo} — ${target.mouldName}" deleted.`,
      });
      await fetchMoulds({ search: debouncedSearch });
    } catch (err) {
      setDeleteError(
        extractMouldApiError(
          err,
          'Failed to delete mould. Please try again.'
        )
      );
    } finally {
      setIsDeleting(false);
    }
  };

  // Delete All handlers
  const handleOpenDeleteAllModal = () => {
    setDeleteAllConfirmText('');
    setDeleteAllError('');
    setIsDeleteAllModalOpen(true);
  };

  const handleCloseDeleteAllModal = () => {
    if (isDeletingAll) return;
    setIsDeleteAllModalOpen(false);
    setDeleteAllConfirmText('');
    setDeleteAllError('');
  };

  const handleConfirmDeleteAll = async () => {
    if (isDeletingAll || deleteAllConfirmText.trim() !== 'DELETE') return;

    setIsDeletingAll(true);
    setDeleteAllError('');

    try {
      const result = await deleteAllMoulds();
      setIsDeleteAllModalOpen(false);
      setDeleteAllConfirmText('');
      setMaterialFilter('');
      setPmCycleFilter('');
      setFeedbackBanner({
        type: 'success',
        message:
          result.deletedCount > 0
            ? `Deleted all ${result.deletedCount} mould record${result.deletedCount === 1 ? '' : 's'} successfully.`
            : result.message || 'No active moulds to delete.',
      });
      await fetchMoulds({ search: debouncedSearch });
    } catch (err) {
      setDeleteAllError(
        extractMouldApiError(
          err,
          'Failed to delete all moulds. Please try again.'
        )
      );
    } finally {
      setIsDeletingAll(false);
    }
  };

  // Upload Excel handlers
  const handleOpenUploadModal = () => {
    setSelectedFile(null);
    setUploadMode('upsert');
    setUploadError('');
    setUploadSummary(null);
    setIsUploadModalOpen(true);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleCloseUploadModal = () => {
    if (isUploadingExcel) return;
    setIsUploadModalOpen(false);
    setSelectedFile(null);
    setUploadError('');
    setUploadSummary(null);
  };

  const handleExcelFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    setUploadError('');
    setUploadSummary(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const lowerName = file.name.toLowerCase();
    if (
      !lowerName.endsWith('.xlsx') &&
      !lowerName.endsWith('.xls') &&
      !lowerName.endsWith('.csv')
    ) {
      setSelectedFile(null);
      setUploadError('Please select a valid .xlsx, .xls, or .csv file.');
      return;
    }
    setSelectedFile(file);
  };

  const handleUploadExcelSubmit = async () => {
    if (!selectedFile || isUploadingExcel) {
      if (!selectedFile) {
        setUploadError('Please choose an Excel or CSV file to upload.');
      }
      return;
    }

    setIsUploadingExcel(true);
    setUploadError('');
    setUploadSummary(null);

    try {
      const summary = await uploadMouldsExcel(selectedFile, {
        mode: uploadMode,
      });

      await fetchMoulds({ search: debouncedSearch });

      if (summary.errors.length === 0) {
        setIsUploadModalOpen(false);
        setSelectedFile(null);
        setUploadSummary(null);
        setFeedbackBanner({
          type: 'success',
          message: `Upload complete: ${summary.totalRows} row(s) processed — ${summary.createdCount} created, ${summary.updatedCount} updated, ${summary.skippedCount} skipped.`,
        });
      } else {
        // Keep modal open so user can inspect row-level errors clearly
        setUploadSummary(summary);
        setFeedbackBanner({
          type: 'success',
          message: `Upload finished with ${summary.errors.length} row issue(s): ${summary.createdCount} created, ${summary.updatedCount} updated, ${summary.skippedCount} skipped.`,
        });
      }
    } catch (err) {
      setUploadError(
        extractMouldApiError(
          err,
          'Failed to upload Excel file. Please verify the file format and try again.'
        )
      );
    } finally {
      setIsUploadingExcel(false);
    }
  };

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

      {/* Load Error Banner with Retry */}
      {loadError && (
        <div className="rounded-2xl border border-red-200 bg-[#feeceb] px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold text-[#b91c1c]">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </span>
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 hover:bg-red-50 text-[#b91c1c] text-xs font-bold transition-colors cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Mould Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Total Moulds
            </p>
            <p className="text-2xl font-extrabold text-[#0f172a] mt-1">
              {isLoading ? '—' : moulds.length}
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#ecfdf5] text-[#059669] flex items-center justify-center shrink-0">
            <Boxes className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              PM Cycle Profiles
            </p>
            <p className="text-2xl font-extrabold text-[#0f172a] mt-1">
              {isLoading ? '—' : pmCycleOptions.length}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[#ecfdf5] text-[#047857] text-[11px] font-bold">
            Active
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Raw Materials
            </p>
            <p className="text-2xl font-extrabold text-[#0f172a] mt-1">
              {isLoading ? '—' : materialOptions.length}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] text-[#475569] text-[11px] font-bold">
            {isLoading ? 'Loading...' : `${filteredMoulds.length} Shown`}
          </span>
        </div>
      </section>

      {/* Mould Master Register & Status Table Section (Matches Machine Status Design System) */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-[#f1f5f9] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#0f172a]">
                Mould Master Register &amp; Status
              </h3>
              <p className="text-xs font-medium text-[#64748b] mt-0.5">
                Overview of registered moulds, PM cycle targets, and plastic raw
                materials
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
                  <span>Reset Filters</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isLoading}
                title="Refresh mould status"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#059669] hover:text-[#059669] disabled:opacity-60 text-[#334155] text-xs font-bold transition-all cursor-pointer disabled:cursor-not-allowed"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={handleOpenDeleteAllModal}
                disabled={
                  moulds.length === 0 ||
                  isLoading ||
                  isUploadingExcel ||
                  isDeleting ||
                  isDeletingAll
                }
                title="Delete all moulds"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#fecaca] bg-[#fff5f5] hover:bg-[#feeceb] disabled:opacity-50 text-[#b91c1c] text-xs font-bold transition-all cursor-pointer disabled:cursor-not-allowed"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete All</span>
              </button>
              <button
                type="button"
                onClick={handleOpenUploadModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#059669] hover:text-[#059669] text-[#334155] text-xs font-bold transition-all cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Excel</span>
              </button>
              <button
                type="button"
                onClick={handleOpenAddModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold shadow-[0_6px_16px_rgba(5,150,105,0.22)] transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Mould</span>
              </button>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
              <SearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search Part No, Mould Name, PM Cycle, Raw Material..."
                className="w-full sm:w-80"
              />

              <select
                value={pmCycleFilter}
                onChange={(e) => setPmCycleFilter(e.target.value)}
                aria-label="Filter by PM Cycle / Target"
                className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#059669] cursor-pointer sm:w-56"
              >
                <option value="">All PM Cycles / Targets</option>
                {pmCycleOptions.map((cycle) => (
                  <option key={cycle} value={cycle}>
                    {cycle}
                  </option>
                ))}
              </select>

              <select
                value={materialFilter}
                onChange={(e) => setMaterialFilter(e.target.value)}
                aria-label="Filter by Plastic Raw Material"
                className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#059669] cursor-pointer sm:w-56"
              >
                <option value="">All Raw Materials</option>
                {materialOptions.map((mat) => (
                  <option key={mat} value={mat}>
                    {mat}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#f1f5f9] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                {TABLE_COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    className={`py-3.5 px-5 whitespace-nowrap ${
                      col.align === 'center' ? 'text-center' : ''
                    } ${col.key === 'slNo' ? 'w-20' : ''}`}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9] text-xs">
              {isLoading ? (
                <tr>
                  <td
                    colSpan={TABLE_COLUMNS.length}
                    className="py-12 px-5 text-center text-xs font-semibold text-[#64748b]"
                  >
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#059669]" />
                      <span>Loading mould records...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedMoulds.length === 0 ? (
                <tr>
                  <td
                    colSpan={TABLE_COLUMNS.length}
                    className="py-12 px-5 text-center text-xs font-semibold text-[#64748b]"
                  >
                    {moulds.length === 0 && !hasActiveFilters
                      ? 'No moulds registered yet. Click "Add Mould" or "Upload Excel" to get started.'
                      : 'No mould records match the current search or filters.'}
                  </td>
                </tr>
              ) : (
                paginatedMoulds.map((mould) => (
                  <tr
                    key={mould.id}
                    className="hover:bg-[#f8fafc] transition-colors"
                  >
                    <td className="py-3.5 px-5 text-center font-bold text-[#334155] whitespace-nowrap">
                      {mould.slNo}
                    </td>
                    <td className="py-3.5 px-5 font-bold text-[#059669] whitespace-nowrap">
                      {mould.partNo}
                    </td>
                    <td className="py-3.5 px-5 font-bold text-[#0f172a]">
                      {mould.mouldName}
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[#334155] whitespace-nowrap">
                      {mould.pmCycleTarget ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#ecfdf5] text-[#059669] text-[11px] font-bold">
                          {mould.pmCycleTarget}
                        </span>
                      ) : (
                        <span className="text-[#94a3b8]">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[#334155] whitespace-nowrap">
                      {mould.plasticRawMaterial ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] text-[#0f172a] text-[11px] font-bold">
                          {mould.plasticRawMaterial}
                        </span>
                      ) : (
                        <span className="text-[#94a3b8]">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            navigate(
                              `/moulds/history/${encodeURIComponent(mould.id)}`,
                              { state: { mould } }
                            )
                          }
                          aria-label={`View history for ${mould.mouldName || mould.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ecfdf5] hover:bg-[#059669] text-[#059669] hover:text-white text-xs font-bold transition-all cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View History</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(mould)}
                          title="Edit Mould"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#d6deeb] bg-white hover:border-[#059669] hover:bg-[#ecfdf5] text-[#334155] hover:text-[#059669] text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenDeleteModal(mould)}
                          title="Delete Mould"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#fecaca] bg-[#fff5f5] hover:bg-[#feeceb] text-[#b91c1c] text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          startItem={startItem}
          endItem={endItem}
          onPageChange={setCurrentPage}
        />
      </section>

      {/* Add / Edit Mould Modal */}
      <Modal
        isOpen={isFormModalOpen}
        onClose={handleCloseFormModal}
        title={editingMouldId !== null ? 'Edit Mould' : 'Add Mould'}
        subtitle={
          editingMouldId !== null
            ? 'Update mould master register details'
            : 'Register a new mould in the Mould Status table'
        }
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleFormSubmit} className="p-6 space-y-4">
          {isLoadingEditDetails && (
            <div className="p-2.5 rounded-xl bg-[#ecfdf5] border border-[#a7f3d0] text-[11px] font-semibold text-[#059669] flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>Refreshing latest mould details...</span>
            </div>
          )}

          {formError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-xs font-semibold text-[#b91c1c] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="mould-part-no"
              className="block text-xs font-bold text-[#334155] mb-1.5"
            >
              Part No <span className="text-red-500">*</span>
            </label>
            <input
              id="mould-part-no"
              type="text"
              disabled={isSubmittingForm}
              value={formData.partNo}
              onChange={(e) => {
                setFormError('');
                setFormData((prev) => ({ ...prev, partNo: e.target.value }));
              }}
              placeholder="e.g. 73822-55R00"
              className="w-full h-10 px-3.5 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold text-[#0f172a] focus:outline-none focus:bg-white focus:border-[#059669] disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="mould-name"
              className="block text-xs font-bold text-[#334155] mb-1.5"
            >
              Mould Name <span className="text-red-500">*</span>
            </label>
            <input
              id="mould-name"
              type="text"
              disabled={isSubmittingForm}
              value={formData.mouldName}
              onChange={(e) => {
                setFormError('');
                setFormData((prev) => ({ ...prev, mouldName: e.target.value }));
              }}
              placeholder="e.g. YSD GARNISH IP RH"
              className="w-full h-10 px-3.5 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold text-[#0f172a] focus:outline-none focus:bg-white focus:border-[#059669] disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="mould-pm-cycle"
              className="block text-xs font-bold text-[#334155] mb-1.5"
            >
              PM Cycle / Target <span className="text-red-500">*</span>
            </label>
            <input
              id="mould-pm-cycle"
              type="text"
              disabled={isSubmittingForm}
              value={formData.pmCycleTarget}
              onChange={(e) => {
                setFormError('');
                setFormData((prev) => ({
                  ...prev,
                  pmCycleTarget: e.target.value,
                }));
              }}
              placeholder="e.g. 35.000 / Three Month"
              className="w-full h-10 px-3.5 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold text-[#0f172a] focus:outline-none focus:bg-white focus:border-[#059669] disabled:opacity-60"
            />
          </div>

          <div>
            <label
              htmlFor="mould-raw-material"
              className="block text-xs font-bold text-[#334155] mb-1.5"
            >
              Plastic Raw Material <span className="text-red-500">*</span>
            </label>
            <input
              id="mould-raw-material"
              type="text"
              disabled={isSubmittingForm}
              value={formData.plasticRawMaterial}
              onChange={(e) => {
                setFormError('');
                setFormData((prev) => ({
                  ...prev,
                  plasticRawMaterial: e.target.value,
                }));
              }}
              placeholder="e.g. APIP4K - 5PK"
              className="w-full h-10 px-3.5 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold text-[#0f172a] focus:outline-none focus:bg-white focus:border-[#059669] disabled:opacity-60"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isSubmittingForm}
              onClick={handleCloseFormModal}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] bg-white hover:bg-[#f8fafc] disabled:opacity-60 text-[#475569] text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmittingForm}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-xs font-bold shadow-[0_6px_16px_rgba(5,150,105,0.22)] transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              {isSubmittingForm && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              <span>
                {isSubmittingForm
                  ? editingMouldId !== null
                    ? 'Saving...'
                    : 'Adding...'
                  : editingMouldId !== null
                    ? 'Save Changes'
                    : 'Add Mould'}
              </span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingMould)}
        onClose={handleCloseDeleteModal}
        title="Delete Mould"
        subtitle="Please confirm removal from Mould Status"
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
            Are you sure you want to delete mould{' '}
            <strong className="text-[#0f172a]">
              {deletingMould?.partNo} — {deletingMould?.mouldName}
            </strong>
            ?
          </p>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleCloseDeleteModal}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] bg-white hover:bg-[#f8fafc] disabled:opacity-60 text-[#475569] text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isDeleting ? 'Deleting...' : 'Delete Mould'}</span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Delete All Confirmation Modal */}
      <Modal
        isOpen={isDeleteAllModalOpen}
        onClose={handleCloseDeleteAllModal}
        title="Delete All Moulds"
        subtitle="This will remove all registered moulds from Mould Status"
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-4">
          {deleteAllError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-xs font-semibold text-[#b91c1c] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{deleteAllError}</span>
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-[#fff5f5] border border-[#fecaca] text-xs text-[#991b1b] space-y-1.5">
            <p className="font-bold">
              Warning: You are about to delete all {moulds.length} active mould
              {moulds.length === 1 ? '' : 's'}.
            </p>
            <p className="leading-relaxed">
              This action removes all moulds from the Mould Status register and
              cannot be undone easily from the UI.
            </p>
          </div>

          <div>
            <label
              htmlFor="delete-all-moulds-confirm"
              className="block text-xs font-bold text-[#334155] mb-1.5"
            >
              Type <span className="font-extrabold text-[#b91c1c]">DELETE</span>{' '}
              to confirm
            </label>
            <input
              id="delete-all-moulds-confirm"
              type="text"
              autoComplete="off"
              disabled={isDeletingAll}
              value={deleteAllConfirmText}
              onChange={(e) => {
                setDeleteAllError('');
                setDeleteAllConfirmText(e.target.value);
              }}
              placeholder="DELETE"
              className="w-full h-10 px-3.5 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-bold text-[#0f172a] focus:outline-none focus:bg-white focus:border-[#dc2626] disabled:opacity-60"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isDeletingAll}
              onClick={handleCloseDeleteAllModal}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] bg-white hover:bg-[#f8fafc] disabled:opacity-60 text-[#475569] text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                isDeletingAll || deleteAllConfirmText.trim() !== 'DELETE'
              }
              onClick={handleConfirmDeleteAll}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {isDeletingAll && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              <span>
                {isDeletingAll ? 'Deleting All...' : 'Delete All Moulds'}
              </span>
            </button>
          </div>
        </div>
      </Modal>

      {/* Upload Excel Modal */}
      <Modal
        isOpen={isUploadModalOpen}
        onClose={handleCloseUploadModal}
        title="Upload Moulds Excel"
        subtitle="Import or update moulds directly into SQL Server from .xlsx, .xls, or .csv"
        maxWidth="max-w-lg"
      >
        <div className="p-6 space-y-4">
          {uploadError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-xs font-semibold text-[#b91c1c] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}

          {uploadSummary && (
            <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0f172a]">
                <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" />
                <span>{uploadSummary.message}</span>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="rounded-lg bg-white border border-[#e2e8f0] p-2">
                  <p className="text-[10px] font-bold uppercase text-[#64748b]">
                    Total
                  </p>
                  <p className="text-sm font-extrabold text-[#0f172a]">
                    {uploadSummary.totalRows}
                  </p>
                </div>
                <div className="rounded-lg bg-[#ecfdf5] border border-[#a7f3d0] p-2">
                  <p className="text-[10px] font-bold uppercase text-[#047857]">
                    Created
                  </p>
                  <p className="text-sm font-extrabold text-[#047857]">
                    {uploadSummary.createdCount}
                  </p>
                </div>
                <div className="rounded-lg bg-[#ecfdf5] border border-[#a7f3d0] p-2">
                  <p className="text-[10px] font-bold uppercase text-[#059669]">
                    Updated
                  </p>
                  <p className="text-sm font-extrabold text-[#059669]">
                    {uploadSummary.updatedCount}
                  </p>
                </div>
                <div className="rounded-lg bg-[#fff7ed] border border-[#fed7aa] p-2">
                  <p className="text-[10px] font-bold uppercase text-[#c2410c]">
                    Skipped
                  </p>
                  <p className="text-sm font-extrabold text-[#c2410c]">
                    {uploadSummary.skippedCount}
                  </p>
                </div>
              </div>

              {uploadSummary.errors.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-bold text-[#b91c1c]">
                    Row-Level Issues ({uploadSummary.errors.length}):
                  </p>
                  <div className="max-h-36 overflow-y-auto rounded-lg border border-red-200 bg-white divide-y divide-red-100 text-[11px]">
                    {uploadSummary.errors.map((errItem, idx) => (
                      <div
                        key={`${errItem.row}-${idx}`}
                        className="px-3 py-1.5 flex items-start justify-between gap-2"
                      >
                        <span className="font-bold text-[#0f172a] whitespace-nowrap">
                          Row {errItem.row}
                          {errItem.part_no ? ` (${errItem.part_no})` : ''}:
                        </span>
                        <span className="text-[#b91c1c] text-right">
                          {errItem.reason}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="mould-upload-mode"
              className="block text-xs font-bold text-[#334155] mb-1.5"
            >
              Import Mode
            </label>
            <select
              id="mould-upload-mode"
              disabled={isUploadingExcel}
              value={uploadMode}
              onChange={(e) => setUploadMode(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold text-[#0f172a] focus:outline-none focus:bg-white focus:border-[#059669] disabled:opacity-60"
            >
              {UPLOAD_MODES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="rounded-xl border-2 border-dashed border-[#cbd5e1] bg-[#f8fafc] p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-[#ecfdf5] text-[#059669] flex items-center justify-center mx-auto">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#0f172a]">
                {selectedFile
                  ? selectedFile.name
                  : 'Choose an Excel or CSV file'}
              </p>
              <p className="text-[11px] text-[#64748b] mt-1">
                Supported columns: Sl. No, Part No, Mould Name (or Part Name),
                PM Cycle / Target (or blank header), Plastic Raw Material
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              disabled={isUploadingExcel}
              onChange={handleExcelFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploadingExcel}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-[#d6deeb] hover:border-[#059669] hover:text-[#059669] disabled:opacity-60 text-[#334155] text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{selectedFile ? 'Change File' : 'Browse File'}</span>
            </button>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isUploadingExcel}
              onClick={handleCloseUploadModal}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] bg-white hover:bg-[#f8fafc] disabled:opacity-60 text-[#475569] text-xs font-bold transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {uploadSummary ? 'Close' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={!selectedFile || isUploadingExcel}
              onClick={handleUploadExcelSubmit}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-50 text-white text-xs font-bold shadow-[0_6px_16px_rgba(5,150,105,0.22)] transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              {isUploadingExcel && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              <span>{isUploadingExcel ? 'Uploading...' : 'Upload & Import'}</span>
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default MouldStatus;
