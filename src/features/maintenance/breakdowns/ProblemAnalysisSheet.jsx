import { useRef, useState } from 'react';
import {
  Upload,
  X,
  Loader2,
  ExternalLink,
  Maximize2,
  ImageOff,
  RotateCcw,
  Calendar,
  ChevronDown,
} from 'lucide-react';
import sankoLogo from '../../../assets/images/login-logo.png';
import { createDefaultProblemAnalysisSheet } from './problemAnalysisSheetData';

const cellInputCls =
  'w-full bg-transparent text-[11px] leading-[1.35] text-black font-normal focus:outline-none focus:bg-[#eef4ff]/60 px-1 py-0.5 disabled:cursor-default';
const cellTextareaCls =
  'w-full bg-transparent text-[11px] leading-[1.35] text-black font-normal focus:outline-none focus:bg-[#eef4ff]/60 px-1 py-0.5 resize-none disabled:cursor-default';

const DatePickerCell = ({ value, onChange, disabled }) => {
  const inputRef = useRef(null);
  const normalized = toDateInputValue(value);

  const openPicker = () => {
    if (disabled || !inputRef.current) return;
    if (typeof inputRef.current.showPicker === 'function') {
      try {
        inputRef.current.showPicker();
        return;
      } catch {
        // Fallback to native input click
      }
    }
    inputRef.current.focus();
    inputRef.current.click();
  };

  return (
    <div
      onClick={openPicker}
      className={`relative flex items-center justify-center w-full h-full min-h-[28px] px-1 ${
        disabled ? 'cursor-default' : 'cursor-pointer'
      }`}
    >
      {normalized ? (
        <span className="text-[10.5px] font-medium text-black whitespace-nowrap pr-4">
          {normalized}
        </span>
      ) : null}
      {!disabled && (
        <Calendar
          className={`w-3.5 h-3.5 text-[#475569] shrink-0 ${
            normalized ? 'absolute right-1' : ''
          }`}
        />
      )}
      <input
        ref={inputRef}
        type="date"
        disabled={disabled}
        value={normalized}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Select date"
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
      />
    </div>
  );
};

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

const normalizeDocRowStatus = (val) => {
  if (!val) return '';
  const upper = String(val).trim().toUpperCase();
  if (upper === 'OPEN') return 'Open';
  if (upper === 'CLOSE' || upper === 'CLOSED') return 'Close';
  return '';
};

const ProblemAnalysisSheet = ({
  sheet: sheetProp,
  onChange,
  isReadOnly = false,
  onPhotoFileSelect,
  isUploadingPhoto = false,
  machineName = '',
  breakdownProblemDescription = '',
  validationErrors = {},
}) => {
  const sheet = sheetProp || createDefaultProblemAnalysisSheet();
  const resolvedMachineName = String(
    machineName || sheet.machineName || ''
  ).trim();
  const resolvedProblemDescription = String(
    breakdownProblemDescription || sheet.problemDescription || ''
  );
  const photoInputRef = useRef(null);
  const [enlargedPhotoUrl, setEnlargedPhotoUrl] = useState(null);
  const [failedPhotoUrls, setFailedPhotoUrls] = useState({});
  const [retryCounter, setRetryCounter] = useState(0);

  const problemPhotoUrl =
    sheet.photoLeftUrl ||
    sheet.photoRightUrl ||
    (Array.isArray(sheet.images) && sheet.images.length > 0
      ? sheet.images[0]
      : null) ||
    null;

  const updateSheet = (updater) => {
    if (isReadOnly || typeof onChange !== 'function') return;
    if (typeof updater === 'function') {
      onChange((prev) => updater(prev || sheet));
    } else {
      onChange(updater);
    }
  };

  const handleToggleFoundAt = (field) => {
    if (isReadOnly) return;
    updateSheet((prev) => ({
      ...prev,
      foundAt: {
        ...prev.foundAt,
        [field]: !prev.foundAt?.[field],
      },
    }));
  };

  const handlePhotoUpload = (file) => {
    if (!file || isReadOnly) return;
    if (typeof onPhotoFileSelect === 'function') {
      onPhotoFileSelect('left', file);
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateSheet((prev) => {
        const currentVal = prev?.photoLeftUrl;
        if (typeof currentVal === 'string' && /^https?:\/\//i.test(currentVal)) {
          return prev;
        }
        return {
          ...prev,
          photoLeftUrl: reader.result,
          photoRightUrl: null,
        };
      });
    };
    reader.readAsDataURL(file);
  };

  const handleRemovePhoto = () => {
    if (isReadOnly) return;
    updateSheet((prev) => ({
      ...prev,
      photoLeftUrl: null,
      photoRightUrl: null,
    }));
    if (typeof onPhotoFileSelect === 'function') {
      onPhotoFileSelect('left', null);
    }
  };

  const markPhotoFailed = (url) => {
    if (!url) return;
    setFailedPhotoUrls((prev) => ({ ...prev, [url]: true }));
  };

  const retryPhotoLoad = (url) => {
    if (!url) return;
    setFailedPhotoUrls((prev) => {
      const next = { ...prev };
      delete next[url];
      return next;
    });
    setRetryCounter((c) => c + 1);
  };

  const handleImmediateActionChange = (index, field, value) => {
    updateSheet((prev) => {
      const next = [...prev.immediateActions];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, immediateActions: next };
    });
  };

  const handleFiveWhyChange = (track, index, value) => {
    updateSheet((prev) => {
      const nextTrack = [...prev.fiveWhy[track]];
      nextTrack[index] = value;
      return {
        ...prev,
        fiveWhy: {
          ...prev.fiveWhy,
          [track]: nextTrack,
        },
      };
    });
  };

  const handleCapaChange = (index, field, value) => {
    updateSheet((prev) => {
      const next = [...prev.capaActions];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, capaActions: next };
    });
  };

  const handleVerificationChange = (index, field, value) => {
    updateSheet((prev) => {
      const next = [...prev.verificationCheckpoints];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, verificationCheckpoints: next };
    });
  };

  return (
    <div className="overflow-x-auto p-1 bg-white">
      <div className="min-w-[1220px] bg-white text-black font-sans select-text">
        {/* ==================== TOP HEADER + METADATA + FOUND AT ==================== */}
        <table className="w-full border-collapse table-fixed">
          <colgroup>
            <col className="w-[14%]" />
            <col className="w-[45%]" />
            <col className="w-[16%]" />
            <col className="w-[25%]" />
          </colgroup>
          <tbody>
            <tr>
              <td
                rowSpan={3}
                className="border border-[#d1d5db] align-middle p-2"
              >
                <img
                  src={sankoLogo}
                  alt="Sanko Gosei Logo"
                  className="h-10 w-auto object-contain"
                />
              </td>
              <td
                rowSpan={3}
                colSpan={2}
                className="border border-black text-center align-middle font-bold text-[19px] tracking-wide"
              >
                PROBLEM ANALYSIS SHEET
              </td>
              <td className="border border-black bg-[#ffff00] px-1.5 py-0.5">
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={sheet.docNo}
                  onChange={(e) =>
                    updateSheet({ ...sheet, docNo: e.target.value })
                  }
                  className={`${cellInputCls} font-medium`}
                />
              </td>
            </tr>
            <tr>
              <td className="border border-black bg-[#ffff00] px-1.5 py-0.5">
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={sheet.revNo}
                  onChange={(e) =>
                    updateSheet({ ...sheet, revNo: e.target.value })
                  }
                  className={`${cellInputCls} font-medium`}
                />
              </td>
            </tr>
            <tr>
              <td className="border border-black bg-[#ffff00] px-1.5 py-0.5">
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={sheet.revDate}
                  onChange={(e) =>
                    updateSheet({ ...sheet, revDate: e.target.value })
                  }
                  className={`${cellInputCls} font-medium`}
                />
              </td>
            </tr>

            <tr>
              <td className="border border-[#d1d5db] border-t-black px-2 py-1.5 text-[11px] font-bold align-middle">
                PROBLEM DESCRIPTION :-
              </td>
              <td className="border border-black px-1.5 py-1 align-top bg-[#f8fafc]">
                <textarea
                  rows={3}
                  readOnly
                  disabled
                  value={resolvedProblemDescription}
                  className={`${cellTextareaCls} text-black disabled:text-black`}
                />
              </td>
              <td className="border-0 bg-white" />
              <td
                rowSpan={2}
                className="border-2 border-black p-0 align-top overflow-hidden"
              >
                <table className="w-full h-full border-collapse table-fixed">
                  <tbody>
                    <tr>
                      <td
                        colSpan={3}
                        className="border-b border-black px-2 py-1 text-[11px]"
                      >
                        <div className="flex items-start justify-between gap-1.5 min-w-0">
                          <span className="font-bold whitespace-nowrap shrink-0">
                            FOUND AT:
                          </span>
                          <span
                            className="text-[10.5px] font-bold text-black text-right leading-tight break-words min-w-0"
                            title={resolvedMachineName || '—'}
                          >
                            <span className="font-semibold text-[#475569] mr-1">
                              MACHINE:
                            </span>
                            {resolvedMachineName || '—'}
                          </span>
                        </div>
                      </td>
                    </tr>
                    <tr>
                      {['INCOMING', 'FINAL', 'OTHERS'].map((item) => (
                        <td
                          key={item}
                          className="border-b border-r last:border-r-0 border-[#d1d5db] px-1.5 py-1 text-[10px] whitespace-nowrap"
                        >
                          <label className="inline-flex items-center gap-1 cursor-pointer">
                            <input
                              type="checkbox"
                              disabled={isReadOnly}
                              checked={Boolean(sheet.foundAt?.[item])}
                              onChange={() => handleToggleFoundAt(item)}
                              className="w-3 h-3 accent-[#0c1bd6]"
                            />
                            <span>{item}</span>
                          </label>
                        </td>
                      ))}
                    </tr>
                    <tr>
                      <td className="border-r border-[#d1d5db] px-1.5 py-1 text-[10px] whitespace-nowrap">
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={isReadOnly}
                            checked={Boolean(sheet.foundAt?.INPROCESS)}
                            onChange={() => handleToggleFoundAt('INPROCESS')}
                            className="w-3 h-3 accent-[#0c1bd6]"
                          />
                          <span>INPROCESS</span>
                        </label>
                      </td>
                      <td className="border-r border-[#d1d5db] px-1.5 py-1 text-[10px] whitespace-nowrap">
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={isReadOnly}
                            checked={Boolean(sheet.foundAt?.CUSTOMER)}
                            onChange={() => handleToggleFoundAt('CUSTOMER')}
                            className="w-3 h-3 accent-[#0c1bd6]"
                          />
                          <span>CUSTOMER</span>
                        </label>
                      </td>
                      <td className="px-1.5 py-1 text-[10px]">&nbsp;</td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>

            <tr>
              <td className="border border-[#d1d5db] px-2 py-1 text-[11px] font-bold align-middle">
                DATE OF OCCURRENCE :-
              </td>
              <td className="border border-[#d1d5db] px-1.5 py-1 align-middle">
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={sheet.dateOfOccurrence}
                  onChange={(e) =>
                    updateSheet({
                      ...sheet,
                      dateOfOccurrence: e.target.value,
                    })
                  }
                  className={cellInputCls}
                />
              </td>
              <td className="border-0 bg-white" />
            </tr>

            <tr>
              <td className="border border-[#d1d5db] px-2 py-1.5 text-[11px] font-bold align-middle">
                TEAM MEMBERS :-
                {!isReadOnly && (
                  <span className="text-[#dc2626] ml-0.5">*</span>
                )}
              </td>
              <td
                className={`border px-1.5 py-1 align-middle ${
                  validationErrors?.teamMembers
                    ? 'border-2 border-[#dc2626] bg-[#fef2f2]'
                    : 'border-[#d1d5db]'
                }`}
              >
                <textarea
                  rows={2}
                  disabled={isReadOnly}
                  value={sheet.teamMembers}
                  onChange={(e) =>
                    updateSheet({ ...sheet, teamMembers: e.target.value })
                  }
                  placeholder={!isReadOnly ? 'Enter team members (required)...' : ''}
                  className={cellTextareaCls}
                />
                {validationErrors?.teamMembers && (
                  <p className="print:hidden text-[10px] font-bold text-[#dc2626] px-1 pt-0.5">
                    {validationErrors.teamMembers}
                  </p>
                )}
              </td>
              <td className="border-0 bg-white" />
              <td className="border border-[#d1d5db]" />
            </tr>
          </tbody>
        </table>

        {/* ==================== PROBLEM SKETCH / PHOTO + IMMEDIATE ACTION ==================== */}
        <div className="grid grid-cols-12 gap-3 mt-1">
          <div
            className={`col-span-7 border-2 flex flex-col ${
              validationErrors?.photo ? 'border-[#dc2626]' : 'border-black'
            }`}
          >
            <div className="text-center text-[13px] font-bold py-1 border-b border-[#e5e7eb]">
              PROBLEM SKETCH / PHOTO
              {!isReadOnly && (
                <span className="text-[#dc2626] ml-1">*</span>
              )}
            </div>
            <div className="p-3 flex-1 min-h-[170px] flex flex-col justify-center">
              {!isReadOnly && (
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  multiple={false}
                  disabled={isReadOnly}
                  className="hidden"
                  onChange={(e) => {
                    handlePhotoUpload(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              )}

              {problemPhotoUrl ? (
                <div className="space-y-2">
                  <div
                    key={`${problemPhotoUrl}-${retryCounter}`}
                    className="relative h-40 border border-[#cbd5e1] rounded flex items-center justify-center bg-[#f8fafc] overflow-hidden group"
                  >
                    {failedPhotoUrls[problemPhotoUrl] ? (
                      <div className="flex flex-col items-center gap-1.5 text-[11px] text-[#64748b] p-2 text-center">
                        <ImageOff className="w-4 h-4 text-[#94a3b8]" />
                        <span>Image failed to load</span>
                        <div className="print:hidden flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => retryPhotoLoad(problemPhotoUrl)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#eef4ff] text-[#0c1bd6] font-bold cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Retry</span>
                          </button>
                          <a
                            href={problemPhotoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#0c1bd6] underline font-semibold inline-flex items-center gap-1"
                          >
                            <span>Open URL</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    ) : (
                      <>
                        <img
                          src={problemPhotoUrl}
                          alt="Problem Sketch / Photo"
                          onClick={() => setEnlargedPhotoUrl(problemPhotoUrl)}
                          onError={() => markPhotoFailed(problemPhotoUrl)}
                          className="w-full h-full object-contain cursor-zoom-in"
                        />
                        <div className="print:hidden absolute top-1.5 right-1.5 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => setEnlargedPhotoUrl(problemPhotoUrl)}
                            title="Click to enlarge"
                            className="p-1 rounded bg-black/65 text-white hover:bg-black cursor-pointer"
                          >
                            <Maximize2 className="w-3 h-3" />
                          </button>
                          <a
                            href={problemPhotoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open in new tab"
                            className="p-1 rounded bg-black/65 text-white hover:bg-black"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </>
                    )}

                    {isUploadingPhoto && (
                      <div className="print:hidden absolute inset-0 bg-white/75 flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#0c1bd6]">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Uploading...</span>
                      </div>
                    )}
                  </div>

                  {!isReadOnly && (
                    <div className="print:hidden flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={isUploadingPhoto}
                        onClick={() => photoInputRef.current?.click()}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#eef4ff] hover:bg-[#0c1bd6] text-[#0c1bd6] hover:text-white text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <Upload className="w-3 h-3" />
                        <span>Replace</span>
                      </button>
                      <button
                        type="button"
                        disabled={isUploadingPhoto}
                        onClick={handleRemovePhoto}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#feeceb] hover:bg-[#dc2626] text-[#b91c1c] hover:text-white text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-60"
                      >
                        <X className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : isReadOnly ? (
                <div className="h-36 border border-dashed border-[#cbd5e1] rounded flex flex-col items-center justify-center gap-1 bg-[#f8fafc] text-[11px] font-medium text-[#64748b]">
                  <ImageOff className="w-4 h-4 text-[#94a3b8]" />
                  <span>No problem photo attached</span>
                </div>
              ) : (
                <div
                  className={`h-40 border border-dashed rounded flex flex-col items-center justify-center gap-1.5 ${
                    validationErrors?.photo
                      ? 'border-[#dc2626] bg-[#fef2f2]'
                      : 'border-[#cbd5e1] bg-[#f8fafc]'
                  }`}
                >
                  <button
                    type="button"
                    disabled={isUploadingPhoto}
                    onClick={() => photoInputRef.current?.click()}
                    className="print:hidden flex flex-col items-center gap-1.5 text-xs font-semibold text-[#64748b] hover:text-[#0c1bd6] cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="w-5 h-5" />
                    <span>Upload Problem Photo (1 Image)</span>
                  </button>
                  {validationErrors?.photo && (
                    <p className="print:hidden text-[11px] font-bold text-[#dc2626] px-2 text-center">
                      {validationErrors.photo}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="col-span-5 border-2 border-black">
            <table className="w-full h-full border-collapse table-fixed">
              <colgroup>
                <col className="w-[12%]" />
                <col className="w-[42%]" />
                <col className="w-[24%]" />
                <col className="w-[22%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-black text-[12px] font-bold text-center">
                  <th className="border-r border-black py-1.5 px-1">S.NO.</th>
                  <th className="border-r border-black py-1.5 px-1">
                    IMMEDIATE ACTION
                  </th>
                  <th className="border-r border-black py-1.5 px-1">
                    RESPONSIBILITY
                  </th>
                  <th className="py-1.5 px-1">DATE</th>
                </tr>
              </thead>
              <tbody>
                {sheet.immediateActions.map((row, idx) => (
                  <tr
                    key={idx}
                    className="border-b last:border-b-0 border-black h-[46px]"
                  >
                    <td className="border-r border-black px-1 py-1 align-middle h-[46px]">
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={row.sno}
                        onChange={(e) =>
                          handleImmediateActionChange(
                            idx,
                            'sno',
                            e.target.value
                          )
                        }
                        className={`${cellInputCls} font-bold text-center`}
                      />
                    </td>
                    <td className="border-r border-black px-1 py-1 align-middle h-[46px]">
                      <textarea
                        rows={2}
                        disabled={isReadOnly}
                        value={row.action}
                        onChange={(e) =>
                          handleImmediateActionChange(
                            idx,
                            'action',
                            e.target.value
                          )
                        }
                        className={`${cellTextareaCls} h-[36px]`}
                      />
                    </td>
                    <td className="border-r border-black px-1 py-1 align-middle h-[46px]">
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={row.responsibility}
                        onChange={(e) =>
                          handleImmediateActionChange(
                            idx,
                            'responsibility',
                            e.target.value
                          )
                        }
                        className={cellInputCls}
                      />
                    </td>
                    <td className="px-1 py-1 align-middle h-[46px]">
                      <DatePickerCell
                        disabled={isReadOnly}
                        value={row.date}
                        onChange={(val) =>
                          handleImmediateActionChange(idx, 'date', val)
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* ==================== 5-WHY ANALYSIS ==================== */}
        <div className="mt-2 border border-black">
          <table className="w-full border-collapse table-fixed">
            <colgroup>
              <col className="w-[15%]" />
              <col className="w-[17%]" />
              <col className="w-[17%]" />
              <col className="w-[17%]" />
              <col className="w-[17%]" />
              <col className="w-[17%]" />
            </colgroup>
            <thead>
              <tr>
                <th
                  colSpan={6}
                  className="border-b border-black text-center text-[12px] font-bold py-1.5"
                >
                  5-WHY ANALYSIS
                </th>
              </tr>
              <tr className="border-b border-black text-[12px] font-bold text-center">
                <th className="border-r border-black py-1" />
                <th className="border-r border-black py-1">1</th>
                <th className="border-r border-black py-1">2</th>
                <th className="border-r border-black py-1">3</th>
                <th className="border-r border-black py-1">4</th>
                <th className="py-1">5</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-black h-[84px]">
                <td className="border-r border-black px-2 py-2 text-[11px] font-bold align-middle h-[84px]">
                  OCCURRENCE
                </td>
                {sheet.fiveWhy.occurrence.map((val, idx) => (
                  <td
                    key={idx}
                    className="border-r last:border-r-0 border-black p-1.5 align-middle h-[84px]"
                  >
                    <textarea
                      rows={4}
                      disabled={isReadOnly}
                      value={val}
                      onChange={(e) =>
                        handleFiveWhyChange('occurrence', idx, e.target.value)
                      }
                      className={`${cellTextareaCls} h-[70px]`}
                    />
                  </td>
                ))}
              </tr>
              <tr className="h-[84px]">
                <td className="border-r border-black px-2 py-2 text-[11px] font-bold align-middle h-[84px]">
                  OUTFLOW
                </td>
                {sheet.fiveWhy.outflow.map((val, idx) => (
                  <td
                    key={idx}
                    className="border-r last:border-r-0 border-black p-1.5 align-middle h-[84px]"
                  >
                    <textarea
                      rows={4}
                      disabled={isReadOnly}
                      value={val}
                      onChange={(e) =>
                        handleFiveWhyChange('outflow', idx, e.target.value)
                      }
                      className={`${cellTextareaCls} h-[70px]`}
                    />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        {/* ==================== CORRECTIVE AND PREVENTIVE ACTION + VERIFICATION / CHECK POINT ==================== */}
        <div className="grid grid-cols-12 gap-3 mt-2">
          <div className="col-span-7 border-2 border-black">
            <table className="w-full h-full border-collapse table-fixed">
              <colgroup>
                <col className="w-[11%]" />
                <col className="w-[49%]" />
                <col className="w-[23%]" />
                <col className="w-[17%]" />
              </colgroup>
              <thead>
                <tr className="border-b border-black text-[12px] font-bold text-center">
                  <th className="border-r border-black py-2 px-1">S.NO.</th>
                  <th className="border-r border-black py-2 px-1">
                    CORRECTIVE AND PREVENTIVE ACTION
                  </th>
                  <th className="border-r border-black py-2 px-1">
                    RESPONSIBILITY
                  </th>
                  <th className="py-2 px-1">DATE</th>
                </tr>
              </thead>
              <tbody>
                {sheet.capaActions.slice(0, 6).map((row, idx) => (
                  <tr
                    key={idx}
                    className="border-b last:border-b-0 border-black h-[52px]"
                  >
                    <td className="border-r border-black px-1 py-1 align-middle h-[52px]">
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={row.sno}
                        onChange={(e) =>
                          handleCapaChange(idx, 'sno', e.target.value)
                        }
                        className={`${cellInputCls} text-center`}
                      />
                    </td>
                    <td className="border-r border-black px-1 py-1 align-middle h-[52px]">
                      <textarea
                        rows={2}
                        disabled={isReadOnly}
                        value={row.action}
                        onChange={(e) =>
                          handleCapaChange(idx, 'action', e.target.value)
                        }
                        className={`${cellTextareaCls} h-[42px]`}
                      />
                    </td>
                    <td className="border-r border-black px-1 py-1 align-middle h-[52px]">
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={row.responsibility}
                        onChange={(e) =>
                          handleCapaChange(
                            idx,
                            'responsibility',
                            e.target.value
                          )
                        }
                        className={cellInputCls}
                      />
                    </td>
                    <td className="px-1 py-1 align-middle h-[52px]">
                      <DatePickerCell
                        disabled={isReadOnly}
                        value={row.date}
                        onChange={(val) => handleCapaChange(idx, 'date', val)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="col-span-5 border-2 border-black">
            <table className="w-full h-full border-collapse table-fixed">
              <colgroup>
                <col className="w-[18%]" />
                <col className="w-[46%]" />
                <col className="w-[20%]" />
                <col className="w-[16%]" />
              </colgroup>
              <thead>
                <tr>
                  <th
                    colSpan={4}
                    className="border-b border-black py-1 px-1 text-center text-[11px] font-bold"
                  >
                    VERIFICATION / CHECK POINT (Implementation of countermeasures
                    in process &amp; documentation with data)
                  </th>
                </tr>
                <tr className="border-b border-black text-[11px] font-semibold text-center">
                  <th className="border-r border-black py-1 px-1">
                    Process Documents
                  </th>
                  <th className="border-r border-black py-1 px-1">
                    Description / Standardization
                  </th>
                  <th className="border-r border-black py-1 px-1">
                    Target Date
                  </th>
                  <th className="py-1 px-1">Status</th>
                </tr>
              </thead>
              <tbody>
                {sheet.verificationCheckpoints.map((row, idx) => (
                  <tr
                    key={idx}
                    className="border-b last:border-b-0 border-black h-[52px]"
                  >
                    <td className="border-r border-black px-1 py-1 text-center align-middle h-[52px]">
                      <textarea
                        rows={2}
                        disabled={isReadOnly}
                        value={row.processDocument}
                        onChange={(e) =>
                          handleVerificationChange(
                            idx,
                            'processDocument',
                            e.target.value
                          )
                        }
                        className={`${cellTextareaCls} text-center h-[42px]`}
                      />
                    </td>
                    <td className="border-r border-black px-1 py-1 align-middle h-[52px]">
                      <textarea
                        rows={2}
                        disabled={isReadOnly}
                        value={row.description}
                        onChange={(e) =>
                          handleVerificationChange(
                            idx,
                            'description',
                            e.target.value
                          )
                        }
                        className={`${cellTextareaCls} font-semibold h-[42px]`}
                      />
                    </td>
                    <td className="border-r border-black px-1 py-1 align-middle h-[52px]">
                      <DatePickerCell
                        disabled={isReadOnly}
                        value={row.targetDate}
                        onChange={(val) =>
                          handleVerificationChange(idx, 'targetDate', val)
                        }
                      />
                    </td>
                    <td className="px-1 py-1 align-middle h-[52px]">
                      <div className="relative flex items-center justify-center w-full h-full min-h-[28px]">
                        <select
                          disabled={isReadOnly}
                          value={normalizeDocRowStatus(row.status)}
                          onChange={(e) =>
                            handleVerificationChange(
                              idx,
                              'status',
                              e.target.value
                            )
                          }
                          aria-label="Status"
                          className="w-full h-full appearance-none bg-transparent text-[11px] leading-[1.35] text-black font-normal focus:outline-none focus:bg-[#eef4ff]/60 pl-1.5 pr-5 py-0.5 text-center cursor-pointer disabled:cursor-default"
                        >
                          <option value="" />
                          <option value="Open">Open</option>
                          <option value="Close">Close</option>
                        </select>
                        {!isReadOnly && (
                          <ChevronDown className="w-3.5 h-3.5 text-[#475569] pointer-events-none absolute right-1" />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* ==================== EFFECTIVENESS CHECK + HORIZONTAL DEPLOYMENT + STATUS + REVISION ==================== */}
        <div className="mt-2 border border-black">
          <table className="w-full border-collapse table-fixed">
            <colgroup>
              <col className="w-[30%]" />
              <col className="w-[10%]" />
              <col className="w-[10%]" />
              <col className="w-[35%]" />
              <col className="w-[7.5%]" />
              <col className="w-[7.5%]" />
            </colgroup>
            <tbody>
              <tr className="border-b border-black">
                <td
                  colSpan={3}
                  className="border-r border-black text-center text-[11px] font-bold py-1"
                >
                  Effectiveness Check
                </td>
                <td
                  rowSpan={3}
                  className="border-r border-black px-2 py-1.5 align-top"
                >
                  <div className="text-[11px] font-bold text-black mb-0.5">
                    Horizontal Deployment -
                  </div>
                  <textarea
                    rows={2}
                    disabled={isReadOnly}
                    value={sheet.horizontalDeployment}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        horizontalDeployment: e.target.value,
                      })
                    }
                    className={`${cellTextareaCls} font-bold`}
                  />
                </td>
                <td
                  colSpan={2}
                  className="text-center text-[11px] font-bold py-1"
                >
                  STATUS
                </td>
              </tr>
              <tr className="border-b border-black text-[10px]">
                <td className="border-r border-black text-center py-0.5">
                  Month -1
                </td>
                <td className="border-r border-black text-center py-0.5">
                  Month -2
                </td>
                <td className="border-r border-black text-center py-0.5">
                  Month -3
                </td>
                <td
                  rowSpan={2}
                  onClick={() =>
                    !isReadOnly &&
                    updateSheet({
                      ...sheet,
                      overallStatus:
                        sheet.overallStatus === 'OPEN' ? '' : 'OPEN',
                    })
                  }
                  className={`border-r border-black p-1.5 text-[10px] font-bold align-middle ${!isReadOnly ? 'cursor-pointer' : ''
                    } ${sheet.overallStatus === 'OPEN' ? 'bg-[#eef4ff]/60' : ''}`}
                >
                  OPEN -
                </td>
                <td
                  rowSpan={2}
                  onClick={() =>
                    !isReadOnly &&
                    updateSheet({
                      ...sheet,
                      overallStatus:
                        sheet.overallStatus === 'CLOSED' ? '' : 'CLOSED',
                    })
                  }
                  className={`p-1.5 text-[10px] font-bold align-middle ${!isReadOnly ? 'cursor-pointer' : ''
                    } ${sheet.overallStatus === 'CLOSED' ? 'bg-[#dcfce7]/60' : ''
                    }`}
                >
                  CLOSED -
                </td>
              </tr>
              <tr className="border-b border-black">
                <td className="border-r border-black px-1 py-1">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.effectivenessCheck.month1}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        effectivenessCheck: {
                          ...sheet.effectivenessCheck,
                          month1: e.target.value,
                        },
                      })
                    }
                    className={cellInputCls}
                  />
                </td>
                <td className="border-r border-black px-1 py-1">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.effectivenessCheck.month2}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        effectivenessCheck: {
                          ...sheet.effectivenessCheck,
                          month2: e.target.value,
                        },
                      })
                    }
                    className={cellInputCls}
                  />
                </td>
                <td className="border-r border-black px-1 py-1">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.effectivenessCheck.month3}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        effectivenessCheck: {
                          ...sheet.effectivenessCheck,
                          month3: e.target.value,
                        },
                      })
                    }
                    className={cellInputCls}
                  />
                </td>
              </tr>
            </tbody>
          </table>

          <table className="w-full border-collapse table-fixed">
            <colgroup>
              <col className="w-[30%]" />
              <col className="w-[27%]" />
              <col className="w-[14%]" />
              <col className="w-[14%]" />
              <col className="w-[15%]" />
            </colgroup>
            <thead>
              <tr className="border-b border-black text-[11px] font-bold text-center">
                <th className="border-r border-black py-1 px-1">Revision No.</th>
                <th className="border-r border-black py-1 px-1">
                  Revision Details
                </th>
                <th className="border-r border-black py-1 px-1">
                  Revision Date
                </th>
                <th className="border-r border-black py-1 px-1">Revised By</th>
                <th className="py-1 px-1">Approved By</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-black bg-[#ffff00] h-[56px]">
                <td className="border-r border-black px-1 py-1 text-center align-middle h-[56px]">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.revisionRowYellow.revisionNo}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowYellow: {
                          ...sheet.revisionRowYellow,
                          revisionNo: e.target.value,
                        },
                      })
                    }
                    className={`${cellInputCls} text-center`}
                  />
                </td>
                <td className="border-r border-black px-1 py-1 text-center align-middle h-[56px]">
                  <textarea
                    rows={2}
                    disabled={isReadOnly}
                    value={sheet.revisionRowYellow.revisionDetails}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowYellow: {
                          ...sheet.revisionRowYellow,
                          revisionDetails: e.target.value,
                        },
                      })
                    }
                    className={`${cellTextareaCls} text-center h-[44px]`}
                  />
                </td>
                <td className="border-r border-black px-1 py-1 text-center align-middle h-[56px]">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.revisionRowYellow.revisionDate}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowYellow: {
                          ...sheet.revisionRowYellow,
                          revisionDate: e.target.value,
                        },
                      })
                    }
                    className={`${cellInputCls} text-center`}
                  />
                </td>
                <td className="border-r border-black px-1 py-1 text-center align-middle h-[56px]">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.revisionRowYellow.revisedBy}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowYellow: {
                          ...sheet.revisionRowYellow,
                          revisedBy: e.target.value,
                        },
                      })
                    }
                    className={`${cellInputCls} text-center`}
                  />
                </td>
                <td className="px-1 py-1 text-center align-middle h-[56px]">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.revisionRowYellow.approvedBy}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowYellow: {
                          ...sheet.revisionRowYellow,
                          approvedBy: e.target.value,
                        },
                      })
                    }
                    className={`${cellInputCls} text-center`}
                  />
                </td>
              </tr>

              <tr className="border-b border-black h-[56px]">
                <td className="border-r border-black px-1.5 py-1 align-middle h-[56px]">
                  <textarea
                    rows={2}
                    disabled={isReadOnly}
                    value={sheet.revisionRowCurrent.revisionNo}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowCurrent: {
                          ...sheet.revisionRowCurrent,
                          revisionNo: e.target.value,
                        },
                      })
                    }
                    className={`${cellTextareaCls} h-[44px]`}
                  />
                </td>
                <td className="border-r border-black px-1.5 py-1 align-middle h-[56px]">
                  <textarea
                    rows={2}
                    disabled={isReadOnly}
                    value={sheet.revisionRowCurrent.revisionDetails}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowCurrent: {
                          ...sheet.revisionRowCurrent,
                          revisionDetails: e.target.value,
                        },
                      })
                    }
                    className={`${cellTextareaCls} h-[44px]`}
                  />
                </td>
                <td className="border-r border-black px-1.5 py-1 align-middle h-[56px]">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.revisionRowCurrent.revisionDate}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowCurrent: {
                          ...sheet.revisionRowCurrent,
                          revisionDate: e.target.value,
                        },
                      })
                    }
                    className={cellInputCls}
                  />
                </td>
                <td className="border-r border-black px-1.5 py-1 align-middle h-[56px]">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.revisionRowCurrent.revisedBy}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowCurrent: {
                          ...sheet.revisionRowCurrent,
                          revisedBy: e.target.value,
                        },
                      })
                    }
                    className={cellInputCls}
                  />
                </td>
                <td className="px-1.5 py-1 align-middle h-[56px]">
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={sheet.revisionRowCurrent.approvedBy}
                    onChange={(e) =>
                      updateSheet({
                        ...sheet,
                        revisionRowCurrent: {
                          ...sheet.revisionRowCurrent,
                          approvedBy: e.target.value,
                        },
                      })
                    }
                    className={cellInputCls}
                  />
                </td>
              </tr>

              <tr>
                <td colSpan={2} className="border-r border-black px-2 py-1.5">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-medium whitespace-nowrap">
                      Prepared By -
                    </span>
                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={sheet.preparedBy}
                      onChange={(e) =>
                        updateSheet({ ...sheet, preparedBy: e.target.value })
                      }
                      className={cellInputCls}
                    />
                  </div>
                </td>
                <td
                  colSpan={2}
                  className="border-r border-black bg-[#ffff00] px-2 py-1.5"
                >
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-medium whitespace-nowrap">
                      Verified By Prod. HOD / Maintenance HOD-
                    </span>
                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={sheet.verifiedByHod}
                      onChange={(e) =>
                        updateSheet({
                          ...sheet,
                          verifiedByHod: e.target.value,
                        })
                      }
                      className={cellInputCls}
                    />
                  </div>
                </td>
                <td className="bg-[#ffff00] px-2 py-1.5">
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-medium whitespace-nowrap">
                      Approved by QA HOD -
                    </span>
                    <input
                      type="text"
                      disabled={isReadOnly}
                      value={sheet.approvedByQaHod}
                      onChange={(e) =>
                        updateSheet({
                          ...sheet,
                          approvedByQaHod: e.target.value,
                        })
                      }
                      className={cellInputCls}
                    />
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Click-to-Enlarge Photo Lightbox */}
      {enlargedPhotoUrl && (
        <div
          className="print:hidden fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setEnlargedPhotoUrl(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#e2e8f0]">
              <span className="text-xs font-extrabold text-[#0f172a]">
                Problem Sketch / Photo Preview
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={enlargedPhotoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0c1bd6] hover:bg-[#0c1bd6] hover:text-white text-xs font-bold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in New Tab</span>
                </a>
                <button
                  type="button"
                  onClick={() => setEnlargedPhotoUrl(null)}
                  className="p-1.5 rounded-lg text-[#475569] hover:bg-[#f1f5f9] cursor-pointer"
                  title="Close preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 bg-[#f8fafc] flex items-center justify-center max-h-[80vh] overflow-auto">
              <img
                src={enlargedPhotoUrl}
                alt="Enlarged Problem Sketch"
                className="max-w-full max-h-[72vh] object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProblemAnalysisSheet;

