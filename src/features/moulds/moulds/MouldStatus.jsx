import { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  Boxes,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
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

const INITIAL_MOULD_RECORDS = [
  {
    id: 1,
    slNo: 1,
    partNo: '73822-55R00',
    mouldName: 'YSD GARNISH IP RH',
    pmCycleTarget: '35.000 / Three Month',
    plasticRawMaterial: 'APIP4K - 5PK',
  },
  {
    id: 2,
    slNo: 2,
    partNo: '73822-55R50',
    mouldName: 'YSD GARNISH IP LH',
    pmCycleTarget: '35.000 / Three Month',
    plasticRawMaterial: 'APIP4K - 5PK',
  },
  {
    id: 3,
    slNo: 3,
    partNo: '73311-55R00',
    mouldName: 'YSD PANNEL INSTUMENT CLUSTER RH',
    pmCycleTarget: '35.000 / Three Month',
    plasticRawMaterial: 'APIP4K - 5PK',
  },
  {
    id: 4,
    slNo: 4,
    partNo: '73311-55R50',
    mouldName: 'YSD PANNEL INSTRUMENT CLUSTER LH',
    pmCycleTarget: '35.000 / Three Month',
    plasticRawMaterial: 'APIP4K - 5PK',
  },
];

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

const reindexMoulds = (list) =>
  list.map((item, idx) => ({
    ...item,
    slNo: idx + 1,
  }));

const normalizeHeaderKey = (val) =>
  String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');

const parseMouldsFromWorksheet = (worksheet) => {
  const matrix = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });
  if (!Array.isArray(matrix) || matrix.length === 0) return [];

  // Detect header row (first row containing Part No / Mould Name / Part Name)
  let headerRowIdx = 0;
  for (let i = 0; i < Math.min(matrix.length, 5); i += 1) {
    const joined = (matrix[i] || []).map(normalizeHeaderKey).join(' ');
    if (
      joined.includes('partno') ||
      joined.includes('mouldname') ||
      joined.includes('partname') ||
      joined.includes('plasticrawmaterial')
    ) {
      headerRowIdx = i;
      break;
    }
  }

  const headerCells = (matrix[headerRowIdx] || []).map(normalizeHeaderKey);
  const findColIdx = (patterns, fallbackIdx) => {
    const found = headerCells.findIndex((h) =>
      patterns.some((p) => h === p || h.includes(p))
    );
    return found >= 0 ? found : fallbackIdx;
  };

  const partNoIdx = findColIdx(['partno', 'partnumber'], 1);
  const mouldNameIdx = findColIdx(['mouldname', 'partname', 'moldname'], 2);
  const pmCycleIdx = findColIdx(
    ['pmcycletarget', 'pmcycle', 'target', 'cycle', 'frequency'],
    3
  );
  const materialIdx = findColIdx(
    ['plasticrawmaterial', 'rawmaterial', 'material'],
    4
  );

  const parsed = [];
  for (let r = headerRowIdx + 1; r < matrix.length; r += 1) {
    const row = matrix[r] || [];
    const partNo = String(row[partNoIdx] ?? '').trim();
    const mouldName = String(row[mouldNameIdx] ?? '').trim();
    const pmCycleTarget = String(row[pmCycleIdx] ?? '').trim();
    const plasticRawMaterial = String(row[materialIdx] ?? '').trim();

    if (!partNo && !mouldName) continue;
    parsed.push({
      partNo: partNo || '-',
      mouldName: mouldName || '-',
      pmCycleTarget: pmCycleTarget || '-',
      plasticRawMaterial: plasticRawMaterial || '-',
    });
  }

  return parsed;
};

const MouldStatus = () => {
  const [moulds, setMoulds] = useState(INITIAL_MOULD_RECORDS);
  const nextIdRef = useRef(INITIAL_MOULD_RECORDS.length + 1);
  const fileInputRef = useRef(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [materialFilter, setMaterialFilter] = useState('');
  const [pmCycleFilter, setPmCycleFilter] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState(null);

  // Add / Edit Modal state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingMouldId, setEditingMouldId] = useState(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  // Delete Confirmation Modal state
  const [deletingMould, setDeletingMould] = useState(null);

  // Upload Excel Modal state
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [isParsingExcel, setIsParsingExcel] = useState(false);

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
    const q = searchQuery.trim().toLowerCase();
    return moulds.filter((mould) => {
      if (materialFilter && mould.plasticRawMaterial !== materialFilter) {
        return false;
      }
      if (pmCycleFilter && mould.pmCycleTarget !== pmCycleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(mould.slNo).includes(q) ||
        String(mould.partNo || '').toLowerCase().includes(q) ||
        String(mould.mouldName || '').toLowerCase().includes(q) ||
        String(mould.pmCycleTarget || '').toLowerCase().includes(q) ||
        String(mould.plasticRawMaterial || '').toLowerCase().includes(q)
      );
    });
  }, [moulds, searchQuery, materialFilter, pmCycleFilter]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || materialFilter || pmCycleFilter
  );

  const handleResetFilters = () => {
    setSearchQuery('');
    setMaterialFilter('');
    setPmCycleFilter('');
    setFeedbackBanner(null);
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
    `${searchQuery}|${materialFilter}|${pmCycleFilter}`
  );

  // Add / Edit handlers
  const handleOpenAddModal = () => {
    setEditingMouldId(null);
    setFormData(EMPTY_FORM);
    setFormError('');
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (mould) => {
    setEditingMouldId(mould.id);
    setFormData({
      partNo: mould.partNo || '',
      mouldName: mould.mouldName || '',
      pmCycleTarget: mould.pmCycleTarget || '',
      plasticRawMaterial: mould.plasticRawMaterial || '',
    });
    setFormError('');
    setIsFormModalOpen(true);
  };

  const handleCloseFormModal = () => {
    setIsFormModalOpen(false);
    setEditingMouldId(null);
    setFormData(EMPTY_FORM);
    setFormError('');
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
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

    if (editingMouldId !== null) {
      setMoulds((prev) =>
        reindexMoulds(
          prev.map((m) =>
            m.id === editingMouldId
              ? {
                  ...m,
                  partNo,
                  mouldName,
                  pmCycleTarget,
                  plasticRawMaterial,
                }
              : m
          )
        )
      );
      setFeedbackBanner({
        type: 'success',
        message: `Mould "${partNo} — ${mouldName}" updated successfully.`,
      });
    } else {
      const newId = nextIdRef.current;
      nextIdRef.current += 1;
      setMoulds((prev) =>
        reindexMoulds([
          ...prev,
          {
            id: newId,
            slNo: prev.length + 1,
            partNo,
            mouldName,
            pmCycleTarget,
            plasticRawMaterial,
          },
        ])
      );
      setFeedbackBanner({
        type: 'success',
        message: `Mould "${partNo} — ${mouldName}" added successfully.`,
      });
    }

    handleCloseFormModal();
  };

  // Delete handlers
  const handleConfirmDelete = () => {
    if (!deletingMould) return;
    const removed = deletingMould;
    setMoulds((prev) =>
      reindexMoulds(prev.filter((m) => m.id !== removed.id))
    );
    setDeletingMould(null);
    setFeedbackBanner({
      type: 'success',
      message: `Mould "${removed.partNo} — ${removed.mouldName}" deleted.`,
    });
  };

  // Excel upload handlers
  const handleOpenUploadModal = () => {
    setSelectedFile(null);
    setUploadError('');
    setIsUploadModalOpen(true);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleCloseUploadModal = () => {
    if (isParsingExcel) return;
    setIsUploadModalOpen(false);
    setSelectedFile(null);
    setUploadError('');
  };

  const handleExcelFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    setUploadError('');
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

  const handleImportExcel = async () => {
    if (!selectedFile) {
      setUploadError('Please choose an Excel or CSV file to upload.');
      return;
    }
    setIsParsingExcel(true);
    setUploadError('');
    try {
      const arrayBuffer = await selectedFile.arrayBuffer();
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames?.[0];
      if (!firstSheetName) {
        throw new Error('The selected workbook contains no sheets.');
      }
      const worksheet = workbook.Sheets[firstSheetName];
      const parsedRows = parseMouldsFromWorksheet(worksheet);

      if (parsedRows.length === 0) {
        throw new Error(
          'No valid mould rows found. Ensure columns include Part No and Mould Name (or Part Name).'
        );
      }

      const newItems = parsedRows.map((row) => {
        const id = nextIdRef.current;
        nextIdRef.current += 1;
        return {
          id,
          slNo: 0,
          ...row,
        };
      });

      setMoulds((prev) => reindexMoulds([...prev, ...newItems]));
      setIsUploadModalOpen(false);
      setSelectedFile(null);
      setFeedbackBanner({
        type: 'success',
        message: `Imported ${newItems.length} mould record${newItems.length > 1 ? 's' : ''} from "${selectedFile.name}".`,
      });
    } catch (err) {
      setUploadError(
        err?.message || 'Unable to parse the selected Excel file.'
      );
    } finally {
      setIsParsingExcel(false);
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

      {/* Mould Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              Total Moulds
            </p>
            <p className="text-2xl font-extrabold text-[#0f172a] mt-1">
              {moulds.length}
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-[#eef4ff] text-[#0c1bd6] flex items-center justify-center shrink-0">
            <Boxes className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748b]">
              PM Cycle Profiles
            </p>
            <p className="text-2xl font-extrabold text-[#0f172a] mt-1">
              {pmCycleOptions.length}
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
              {materialOptions.length}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] text-[#475569] text-[11px] font-bold">
            {filteredMoulds.length} Shown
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
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#0c1bd6] hover:text-[#0c1bd6] text-[#334155] text-xs font-bold transition-all cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Filters</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleResetFilters}
                title="Refresh mould status"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#0c1bd6] hover:text-[#0c1bd6] text-[#334155] text-xs font-bold transition-all cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={handleOpenUploadModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#d6deeb] hover:border-[#0c1bd6] hover:text-[#0c1bd6] text-[#334155] text-xs font-bold transition-all cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Upload Excel</span>
              </button>
              <button
                type="button"
                onClick={handleOpenAddModal}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] transition-all cursor-pointer"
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
                className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer sm:w-56"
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
                className="h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer sm:w-56"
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
              {paginatedMoulds.length === 0 ? (
                <tr>
                  <td
                    colSpan={TABLE_COLUMNS.length}
                    className="py-12 px-5 text-center text-xs font-semibold text-[#64748b]"
                  >
                    No mould records match the current search or filters.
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
                    <td className="py-3.5 px-5 font-bold text-[#0c1bd6] whitespace-nowrap">
                      {mould.partNo}
                    </td>
                    <td className="py-3.5 px-5 font-bold text-[#0f172a]">
                      {mould.mouldName}
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[#334155] whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0c1bd6] text-[11px] font-bold">
                        {mould.pmCycleTarget}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 font-semibold text-[#334155] whitespace-nowrap">
                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#f8fafc] border border-[#e2e8f0] text-[#0f172a] text-[11px] font-bold">
                        {mould.plasticRawMaterial}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(mould)}
                          title="Edit Mould"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#d6deeb] bg-white hover:border-[#0c1bd6] hover:bg-[#eef4ff] text-[#334155] hover:text-[#0c1bd6] text-[11px] font-bold transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingMould(mould)}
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
              value={formData.partNo}
              onChange={(e) => {
                setFormError('');
                setFormData((prev) => ({ ...prev, partNo: e.target.value }));
              }}
              placeholder="e.g. 73822-55R00"
              className="w-full h-10 px-3.5 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold text-[#0f172a] focus:outline-none focus:bg-white focus:border-[#0c1bd6]"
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
              value={formData.mouldName}
              onChange={(e) => {
                setFormError('');
                setFormData((prev) => ({ ...prev, mouldName: e.target.value }));
              }}
              placeholder="e.g. YSD GARNISH IP RH"
              className="w-full h-10 px-3.5 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold text-[#0f172a] focus:outline-none focus:bg-white focus:border-[#0c1bd6]"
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
              value={formData.pmCycleTarget}
              onChange={(e) => {
                setFormError('');
                setFormData((prev) => ({
                  ...prev,
                  pmCycleTarget: e.target.value,
                }));
              }}
              placeholder="e.g. 35.000 / Three Month"
              className="w-full h-10 px-3.5 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold text-[#0f172a] focus:outline-none focus:bg-white focus:border-[#0c1bd6]"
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
              value={formData.plasticRawMaterial}
              onChange={(e) => {
                setFormError('');
                setFormData((prev) => ({
                  ...prev,
                  plasticRawMaterial: e.target.value,
                }));
              }}
              placeholder="e.g. APIP4K - 5PK"
              className="w-full h-10 px-3.5 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-semibold text-[#0f172a] focus:outline-none focus:bg-white focus:border-[#0c1bd6]"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              onClick={handleCloseFormModal}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] bg-white hover:bg-[#f8fafc] text-[#475569] text-xs font-bold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] transition-all cursor-pointer"
            >
              {editingMouldId !== null ? 'Save Changes' : 'Add Mould'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deletingMould)}
        onClose={() => setDeletingMould(null)}
        title="Delete Mould"
        subtitle="Please confirm removal from Mould Status"
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-4">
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
              onClick={() => setDeletingMould(null)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] bg-white hover:bg-[#f8fafc] text-[#475569] text-xs font-bold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              className="px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              Delete Mould
            </button>
          </div>
        </div>
      </Modal>

      {/* Upload Excel Modal */}
      <Modal
        isOpen={isUploadModalOpen}
        onClose={handleCloseUploadModal}
        title="Upload Moulds Excel"
        subtitle="Import mould rows from .xlsx, .xls, or .csv"
        maxWidth="max-w-lg"
      >
        <div className="p-6 space-y-4">
          {uploadError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-red-200 text-xs font-semibold text-[#b91c1c] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{uploadError}</span>
            </div>
          )}

          <div className="rounded-xl border-2 border-dashed border-[#cbd5e1] bg-[#f8fafc] p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-[#eef4ff] text-[#0c1bd6] flex items-center justify-center mx-auto">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#0f172a]">
                {selectedFile ? selectedFile.name : 'Choose an Excel or CSV file'}
              </p>
              <p className="text-[11px] text-[#64748b] mt-1">
                Expected columns: Sl. No, Part No, Mould Name (or Part Name), PM
                Cycle / Target, Plastic Raw Material
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleExcelFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-[#d6deeb] hover:border-[#0c1bd6] hover:text-[#0c1bd6] text-[#334155] text-xs font-bold transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{selectedFile ? 'Change File' : 'Browse File'}</span>
            </button>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-[#f1f5f9]">
            <button
              type="button"
              disabled={isParsingExcel}
              onClick={handleCloseUploadModal}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] bg-white hover:bg-[#f8fafc] text-[#475569] text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selectedFile || isParsingExcel}
              onClick={handleImportExcel}
              className="px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] disabled:opacity-50 text-white text-xs font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              {isParsingExcel ? 'Importing...' : 'Import Moulds'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default MouldStatus;
