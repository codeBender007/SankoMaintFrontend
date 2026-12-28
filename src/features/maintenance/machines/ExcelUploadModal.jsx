import { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  UploadCloud,
  FileSpreadsheet,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Info,
} from 'lucide-react';
import Modal from '../../../components/common/Modal';
import { machineService } from './machineService';

const ACCEPTED = '.xlsx,.xls,.xlsm';
const isExcel = (file) => /\.(xlsx|xls|xlsm)$/i.test(file?.name || '');

const formatSize = (bytes) =>
  bytes > 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

const ExcelUploadModal = ({ isOpen, onClose, onImportSuccess }) => {
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [sheetMeta, setSheetMeta] = useState([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [duplicateMode, setDuplicateMode] = useState('skip');

  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const reset = () => {
    setFile(null);
    setSheetMeta([]);
    setSelectedSheet('');
    setDuplicateMode('skip');
    setError('');
    setDragging(false);
    setIsImporting(false);
    setImportResult(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const pickFile = async (picked) => {
    setError('');
    setImportResult(null);
    if (!picked) return;

    if (!isExcel(picked)) {
      setFile(null);
      setSheetMeta([]);
      setSelectedSheet('');
      setError('Please select a valid Excel file (.xlsx, .xls, or .xlsm).');
      return;
    }

    setFile(picked);

    try {
      const buffer = await picked.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array', bookSheets: true });
      const names = Array.isArray(wb.SheetNames) ? wb.SheetNames : [];
      const metaList = names.map((name, idx) => {
        const hiddenState = wb.Workbook?.Sheets?.[idx]?.Hidden;
        return {
          name,
          isHidden: hiddenState === 1 || hiddenState === 2,
        };
      });
      const firstVisible = metaList.find((s) => !s.isHidden);
      setSheetMeta(metaList);
      setSelectedSheet(firstVisible ? firstVisible.name : names[0] || '');
    } catch {
      // Allow backend upload even if browser sheet-name inspection fails
      setSheetMeta([]);
      setSelectedSheet('');
    }
  };

  const canConfirmImport = Boolean(file) && !isImporting && !importResult;

  const handleConfirmImport = async () => {
    if (!canConfirmImport) return;
    setError('');
    setIsImporting(true);
    setImportResult(null);

    try {
      const res = await machineService.uploadMachinesExcel(file, {
        sheetName: selectedSheet,
        duplicateMode,
      });

      setImportResult({
        success: res?.success !== false,
        message: res?.message || 'Excel import completed.',
        sheetName: res?.sheet_name || selectedSheet || '—',
        totalRowsParsed: res?.total_rows_parsed ?? 0,
        insertedCount: res?.inserted_count ?? 0,
        skippedCount: res?.skipped_count ?? 0,
        detectedMainMachines: Array.isArray(res?.detected_main_machines)
          ? res.detected_main_machines
          : [],
        warnings: Array.isArray(res?.warnings) ? res.warnings : [],
        errors: Array.isArray(res?.errors) ? res.errors : [],
      });

      if (typeof onImportSuccess === 'function') {
        await onImportSuccess();
      }
    } catch (err) {
      const detail = err?.data?.detail;
      const errMessage =
        (typeof detail === 'string' && detail) ||
        err?.message ||
        'Excel import failed.';
      setError(errMessage);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Upload Machine Master Excel"
      subtitle="Upload your plant workbook (.xlsx, .xls) directly to the server for parsing and database import"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4 text-xs">
        {/* Drop Zone */}
        {!file ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              pickFile(e.dataTransfer.files?.[0]);
            }}
            onClick={() => inputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-8 text-center transition-colors cursor-pointer ${
              dragging
                ? 'border-[#0c1bd6] bg-[#eef4ff]/60'
                : 'border-[#cbd5e1] bg-[#f8fafc] hover:border-[#0c1bd6]'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED}
              className="hidden"
              onChange={(e) => {
                pickFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <div className="w-12 h-12 rounded-2xl bg-[#eef4ff] text-[#0c1bd6] flex items-center justify-center mx-auto mb-3">
              <UploadCloud className="w-6 h-6" />
            </div>
            <p className="text-sm font-bold text-[#0f172a]">
              Drop your Excel workbook here, or{' '}
              <span className="text-[#0c1bd6] underline">browse</span>
            </p>
            <p className="text-[11px] text-[#64748b] mt-1">
              Supports .xlsx, .xls, and .xlsm workbooks (e.g. MOULDING Revised (2))
            </p>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#e8f8ef] text-[#15803d] flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="font-bold text-[#0f172a] truncate">{file.name}</p>
                <p className="text-[11px] text-[#64748b]">
                  {formatSize(file.size)}
                  {sheetMeta.length > 0 && ` • ${sheetMeta.length} sheet(s)`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={reset}
              disabled={isImporting}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-[#64748b] hover:text-[#dc2626] hover:bg-[#feeceb] transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>
        )}

        {/* Upload Options */}
        {file && !importResult && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0]">
            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Worksheet
              </label>
              {sheetMeta.length > 0 ? (
                <select
                  value={selectedSheet}
                  onChange={(e) => setSelectedSheet(e.target.value)}
                  disabled={isImporting}
                  className="w-full h-9 px-2.5 bg-white border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
                >
                  {sheetMeta.map((s) => (
                    <option key={s.name} value={s.name}>
                      {s.name}
                      {s.isHidden ? ' (Hidden)' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={selectedSheet}
                  onChange={(e) => setSelectedSheet(e.target.value)}
                  placeholder="Auto-detect active sheet"
                  disabled={isImporting}
                  className="w-full h-9 px-2.5 bg-white border border-[#d6deeb] rounded-xl font-semibold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
                />
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-[#475569] mb-1">
                Duplicate Serial No Handling
              </label>
              <select
                value={duplicateMode}
                onChange={(e) => setDuplicateMode(e.target.value)}
                disabled={isImporting}
                className="w-full h-9 px-2.5 bg-white border border-[#d6deeb] rounded-xl font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
              >
                <option value="skip">Skip duplicate Serial No rows</option>
                <option value="nullify_duplicate_serial">
                  Import with Serial No set to NULL
                </option>
              </select>
            </div>
          </div>
        )}

        {/* Info Banner */}
        {file && !importResult && !error && (
          <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#eef4ff] border border-[#bfdbfe] text-[#07118c] text-[11px] font-medium">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              The backend parser will automatically detect main machine sections,
              normalize dates/years, and save valid records directly to the database.
            </span>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Backend ExcelUploadResponse Summary */}
        {importResult && (
          <div className="space-y-3 p-4 rounded-2xl border border-[#bbf7d0] bg-[#f0fdf4]">
            <div className="flex items-center gap-2 font-bold text-[#15803d]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{importResult.message}</span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-white rounded-xl p-2.5 border border-[#e2e8f0]">
                <p className="text-[10px] font-bold text-[#64748b] uppercase">
                  Total Parsed
                </p>
                <p className="text-base font-extrabold text-[#0f172a]">
                  {importResult.totalRowsParsed}
                </p>
              </div>
              <div className="bg-white rounded-xl p-2.5 border border-[#bbf7d0]">
                <p className="text-[10px] font-bold text-[#15803d] uppercase">
                  Inserted
                </p>
                <p className="text-base font-extrabold text-[#15803d]">
                  {importResult.insertedCount}
                </p>
              </div>
              <div className="bg-white rounded-xl p-2.5 border border-[#fde68a]">
                <p className="text-[10px] font-bold text-[#b45309] uppercase">
                  Skipped
                </p>
                <p className="text-base font-extrabold text-[#b45309]">
                  {importResult.skippedCount}
                </p>
              </div>
            </div>

            {importResult.detectedMainMachines.length > 0 && (
              <div className="bg-white rounded-xl p-3 border border-[#e2e8f0]">
                <p className="text-[11px] font-bold text-[#475569] mb-1.5">
                  Detected Main Machine Categories ({importResult.sheetName}):
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {importResult.detectedMainMachines.map((cat) => (
                    <span
                      key={cat}
                      className="px-2 py-0.5 rounded-lg bg-[#eef4ff] text-[#0c1bd6] text-[11px] font-bold"
                    >
                      {cat}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {importResult.warnings.length > 0 && (
              <div className="max-h-32 overflow-y-auto bg-white rounded-xl p-3 border border-[#fde68a] space-y-1 text-[11px] text-[#b45309]">
                <p className="font-bold">
                  Warnings ({importResult.warnings.length}):
                </p>
                {importResult.warnings.map((w, idx) => (
                  <p key={idx}>
                    {typeof w === 'string'
                      ? w
                      : `Row ${w.row_number ?? w.row ?? '—'}: ${w.reason ?? w.message ?? JSON.stringify(w)}`}
                  </p>
                ))}
              </div>
            )}

            {importResult.errors.length > 0 && (
              <div className="max-h-32 overflow-y-auto bg-white rounded-xl p-3 border border-[#fecaca] space-y-1 text-[11px] text-[#b91c1c]">
                <p className="font-bold">
                  Row Issues ({importResult.errors.length}):
                </p>
                {importResult.errors.map((errItem, idx) => (
                  <p key={idx}>
                    Row {errItem.row_number ?? errItem.row ?? '—'}
                    {errItem.machine_name ? ` (${errItem.machine_name})` : ''}:{' '}
                    {errItem.reason ?? errItem.detail ?? 'Skipped'}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
          <button
            type="button"
            onClick={handleClose}
            disabled={isImporting}
            className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] hover:bg-[#f8fafc] disabled:opacity-60 cursor-pointer"
          >
            {importResult ? 'Close' : 'Cancel'}
          </button>
          {!importResult && (
            <button
              type="button"
              disabled={!canConfirmImport}
              onClick={handleConfirmImport}
              className="px-5 py-2 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] disabled:opacity-50 text-white font-bold shadow-[0_6px_16px_rgba(12,27,214,0.22)] inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
            >
              {isImporting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{isImporting ? 'Uploading...' : 'Upload & Import'}</span>
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default ExcelUploadModal;
