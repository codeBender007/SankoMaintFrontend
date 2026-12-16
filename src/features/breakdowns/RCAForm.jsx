import { useState, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Save,
  Send,
  Lock,
  AlertTriangle,
  Upload,
  X,
  Printer,
  Download,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import sankoLogo from '../../assets/images/sanko-logo.png';
import { useAuth } from '../../context/AuthContext';
import { useBreakdowns } from '../../context/BreakdownContext';
import { useNotifications } from '../../context/NotificationContext';
import StatusBadge from '../../components/common/StatusBadge';
import { RCA_STATUS_VARIANTS, createEmptyRcaDraft } from './rcaData';
import { createDefaultProblemAnalysisSheet } from './problemAnalysisSheetData';

const cellInputCls =
  'w-full bg-transparent text-[11px] leading-[1.35] text-black font-normal focus:outline-none focus:bg-[#eef4ff]/60 px-1 py-0.5 disabled:cursor-default';
const cellTextareaCls =
  'w-full bg-transparent text-[11px] leading-[1.35] text-black font-normal focus:outline-none focus:bg-[#eef4ff]/60 px-1 py-0.5 resize-none disabled:cursor-default';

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
  const leftPhotoInputRef = useRef(null);
  const rightPhotoInputRef = useRef(null);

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

  const updateSheet = (updater) => {
    setFormData((prev) => {
      const currentSheet =
        prev.problemAnalysisSheet || createDefaultProblemAnalysisSheet();
      const nextSheet =
        typeof updater === 'function' ? updater(currentSheet) : updater;
      return {
        ...prev,
        problemAnalysisSheet: nextSheet,
      };
    });
  };

  const handleToggleFoundAt = (field) => {
    if (isReadOnly) return;
    updateSheet((prev) => ({
      ...prev,
      foundAt: {
        ...prev.foundAt,
        [field]: !prev.foundAt[field],
      },
    }));
  };

  const handlePhotoUpload = (side, file) => {
    if (!file || isReadOnly) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateSheet((prev) => ({
        ...prev,
        [side === 'left' ? 'photoLeftUrl' : 'photoRightUrl']: reader.result,
      }));
    };
    reader.readAsDataURL(file);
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

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const rows = [
      ['PROBLEM ANALYSIS SHEET', '', sheet.docNo],
      ['', '', sheet.revNo],
      ['', '', sheet.revDate],
      ['PROBLEM DESCRIPTION :-', sheet.problemDescription],
      ['DATE OF OCCURRENCE :-', sheet.dateOfOccurrence],
      ['TEAM MEMBERS :-', sheet.teamMembers],
      [],
      ['IMMEDIATE ACTION'],
      ['S.NO.', 'IMMEDIATE ACTION', 'RESPONSIBILITY', 'DATE'],
      ...sheet.immediateActions.map((r) => [
        r.sno,
        r.action,
        r.responsibility,
        r.date,
      ]),
      [],
      ['5-WHY ANALYSIS', '1', '2', '3', '4', '5'],
      ['OCCURRENCE', ...sheet.fiveWhy.occurrence],
      ['OUTFLOW', ...sheet.fiveWhy.outflow],
      [],
      ['CORRECTIVE AND PREVENTIVE ACTION'],
      ['S.NO.', 'CORRECTIVE AND PREVENTIVE ACTION', 'RESPONSIBILITY', 'DATE'],
      ...sheet.capaActions.map((r) => [
        r.sno,
        r.action,
        r.responsibility,
        r.date,
      ]),
      [],
      [
        'VERIFICATION / CHECK POINT (Implementation of countermeasures in process & documentation with data)',
      ],
      [
        'Process Documents',
        'Description / Standardization',
        'Target Date',
        'Status',
      ],
      ...sheet.verificationCheckpoints.map((r) => [
        r.processDocument,
        r.description,
        r.targetDate,
        r.status,
      ]),
    ];
    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Problem Analysis Sheet');
    XLSX.writeFile(wb, `${formData.rcaId || 'Problem_Analysis_Sheet'}.xlsx`);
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
            {formData.rcaId}
          </span>
          <StatusBadge
            status={currentStatus}
            variant={RCA_STATUS_VARIANTS[currentStatus] || 'blue'}
            showDot
          />
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d6deeb] bg-white hover:bg-[#f8fafc] text-[#334155] text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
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
        <div className="overflow-x-auto p-1">
          <div className="min-w-[1220px] bg-white text-black font-sans select-text">
            {/* ==================== TOP HEADER + METADATA + FOUND AT ==================== */}
            <table className="w-full border-collapse table-fixed">
              <colgroup>
                <col className="w-[14%]" />
                <col className="w-[68%]" />
                <col className="w-[18%]" />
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
                  <td className="border border-black px-1.5 py-1 align-top">
                    <textarea
                      rows={3}
                      disabled={isReadOnly}
                      value={sheet.problemDescription}
                      onChange={(e) =>
                        updateSheet({
                          ...sheet,
                          problemDescription: e.target.value,
                        })
                      }
                      className={cellTextareaCls}
                    />
                  </td>
                  <td
                    rowSpan={2}
                    className="border-2 border-black p-0 align-top"
                  >
                    <table className="w-full h-full border-collapse table-fixed">
                      <tbody>
                        <tr>
                          <td
                            colSpan={3}
                            className="border-b border-black text-center text-[11px] font-medium py-1"
                          >
                            FOUND AT:
                          </td>
                        </tr>
                        <tr>
                          {['INCOMING', 'FINAL', 'OTHERS'].map((item) => (
                            <td
                              key={item}
                              className="border-b border-r last:border-r-0 border-[#d1d5db] px-1.5 py-1 text-[10px]"
                            >
                              <label className="inline-flex items-center gap-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={isReadOnly}
                                  checked={Boolean(sheet.foundAt[item])}
                                  onChange={() => handleToggleFoundAt(item)}
                                  className="w-3 h-3 accent-[#0b57d0]"
                                />
                                <span>{item}</span>
                              </label>
                            </td>
                          ))}
                        </tr>
                        <tr>
                          <td className="border-r border-[#d1d5db] px-1.5 py-1 text-[10px]">
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={isReadOnly}
                                checked={Boolean(sheet.foundAt.INPROCESS)}
                                onChange={() =>
                                  handleToggleFoundAt('INPROCESS')
                                }
                                className="w-3 h-3 accent-[#0b57d0]"
                              />
                              <span>INPROCESS</span>
                            </label>
                          </td>
                          <td className="border-r border-[#d1d5db] px-1.5 py-1 text-[10px]">
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={isReadOnly}
                                checked={Boolean(sheet.foundAt.CUSTOMER)}
                                onChange={() => handleToggleFoundAt('CUSTOMER')}
                                className="w-3 h-3 accent-[#0b57d0]"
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
                </tr>

                <tr>
                  <td className="border border-[#d1d5db] px-2 py-1.5 text-[11px] font-bold align-middle">
                    TEAM MEMBERS :-
                  </td>
                  <td className="border border-[#d1d5db] px-1.5 py-1 align-middle">
                    <textarea
                      rows={2}
                      disabled={isReadOnly}
                      value={sheet.teamMembers}
                      onChange={(e) =>
                        updateSheet({ ...sheet, teamMembers: e.target.value })
                      }
                      className={cellTextareaCls}
                    />
                  </td>
                  <td className="border border-[#d1d5db]" />
                </tr>
              </tbody>
            </table>

            {/* ==================== PROBLEM SKETCH / PHOTO + IMMEDIATE ACTION ==================== */}
            <div className="grid grid-cols-12 gap-3 mt-1">
              <div className="col-span-7 border-2 border-black flex flex-col">
                <div className="text-center text-[13px] font-bold py-1 border-b border-[#e5e7eb]">
                  PROBLEM SKETCH / PHOTO
                </div>
                <div className="grid grid-cols-2 gap-4 p-3 flex-1 min-h-[170px] items-center">
                  <div className="relative h-36 border border-dashed border-[#cbd5e1] rounded flex items-center justify-center bg-[#f8fafc] overflow-hidden group">
                    <input
                      ref={leftPhotoInputRef}
                      type="file"
                      accept="image/*"
                      disabled={isReadOnly}
                      className="hidden"
                      onChange={(e) =>
                        handlePhotoUpload('left', e.target.files?.[0])
                      }
                    />
                    {sheet.photoLeftUrl ? (
                      <>
                        <img
                          src={sheet.photoLeftUrl}
                          alt="Problem Sketch Left"
                          className="w-full h-full object-contain"
                        />
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSheet({ ...sheet, photoLeftUrl: null })
                            }
                            title="Remove photo"
                            className="print:hidden absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </>
                    ) : (
                      !isReadOnly && (
                        <button
                          type="button"
                          onClick={() => leftPhotoInputRef.current?.click()}
                          className="print:hidden flex flex-col items-center gap-1 text-[11px] text-[#64748b] hover:text-[#0b57d0] cursor-pointer"
                        >
                          <Upload className="w-4 h-4" />
                          <span>Upload HMI / Problem Photo 1</span>
                        </button>
                      )
                    )}
                  </div>

                  <div className="relative h-36 border border-dashed border-[#cbd5e1] rounded flex items-center justify-center bg-[#f8fafc] overflow-hidden group">
                    <input
                      ref={rightPhotoInputRef}
                      type="file"
                      accept="image/*"
                      disabled={isReadOnly}
                      className="hidden"
                      onChange={(e) =>
                        handlePhotoUpload('right', e.target.files?.[0])
                      }
                    />
                    {sheet.photoRightUrl ? (
                      <>
                        <img
                          src={sheet.photoRightUrl}
                          alt="Problem Sketch Right"
                          className="w-full h-full object-contain"
                        />
                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSheet({ ...sheet, photoRightUrl: null })
                            }
                            title="Remove photo"
                            className="print:hidden absolute top-1 right-1 p-1 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </>
                    ) : (
                      !isReadOnly && (
                        <button
                          type="button"
                          onClick={() => rightPhotoInputRef.current?.click()}
                          className="print:hidden flex flex-col items-center gap-1 text-[11px] text-[#64748b] hover:text-[#0b57d0] cursor-pointer"
                        >
                          <Upload className="w-4 h-4" />
                          <span>Upload Sketch / Photo 2</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>

              <div className="col-span-5 border-2 border-black">
                <table className="w-full h-full border-collapse table-fixed">
                  <colgroup>
                    <col className="w-[12%]" />
                    <col className="w-[46%]" />
                    <col className="w-[24%]" />
                    <col className="w-[18%]" />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-black text-[12px] font-bold text-center">
                      <th className="border-r border-black py-1.5 px-1">
                        S.NO.
                      </th>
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
                        className="border-b last:border-b-0 border-black"
                      >
                        <td className="border-r border-black px-1 py-1 align-middle">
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
                            className={`${cellInputCls} font-bold`}
                          />
                        </td>
                        <td className="border-r border-black px-1 py-1 align-middle">
                          <textarea
                            rows={idx === 0 ? 3 : 1}
                            disabled={isReadOnly}
                            value={row.action}
                            onChange={(e) =>
                              handleImmediateActionChange(
                                idx,
                                'action',
                                e.target.value
                              )
                            }
                            className={cellTextareaCls}
                          />
                        </td>
                        <td className="border-r border-black px-1 py-1 align-middle">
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
                        <td className="px-1 py-1 align-middle">
                          <input
                            type="text"
                            disabled={isReadOnly}
                            value={row.date}
                            onChange={(e) =>
                              handleImmediateActionChange(
                                idx,
                                'date',
                                e.target.value
                              )
                            }
                            className={cellInputCls}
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
                  <tr className="border-b border-black">
                    <td className="border-r border-black px-2 py-2 text-[11px] font-bold align-middle">
                      OCCURRENCE
                    </td>
                    {sheet.fiveWhy.occurrence.map((val, idx) => (
                      <td
                        key={idx}
                        className="border-r last:border-r-0 border-black p-1.5 align-middle"
                      >
                        <textarea
                          rows={4}
                          disabled={isReadOnly}
                          value={val}
                          onChange={(e) =>
                            handleFiveWhyChange(
                              'occurrence',
                              idx,
                              e.target.value
                            )
                          }
                          className={cellTextareaCls}
                        />
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="border-r border-black px-2 py-2 text-[11px] font-bold align-middle">
                      OUTFLOW
                    </td>
                    {sheet.fiveWhy.outflow.map((val, idx) => (
                      <td
                        key={idx}
                        className="border-r last:border-r-0 border-black p-1.5 align-middle"
                      >
                        <textarea
                          rows={4}
                          disabled={isReadOnly}
                          value={val}
                          onChange={(e) =>
                            handleFiveWhyChange('outflow', idx, e.target.value)
                          }
                          className={cellTextareaCls}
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
                    <col className="w-[53%]" />
                    <col className="w-[23%]" />
                    <col className="w-[13%]" />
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
                    {sheet.capaActions.map((row, idx) => (
                      <tr
                        key={idx}
                        className="border-b last:border-b-0 border-black"
                      >
                        <td className="border-r border-black px-1 py-1 align-middle">
                          <input
                            type="text"
                            disabled={isReadOnly}
                            value={row.sno}
                            onChange={(e) =>
                              handleCapaChange(idx, 'sno', e.target.value)
                            }
                            className={cellInputCls}
                          />
                        </td>
                        <td className="border-r border-black px-1 py-1 align-middle">
                          <textarea
                            rows={idx < 5 ? 3 : 1}
                            disabled={isReadOnly}
                            value={row.action}
                            onChange={(e) =>
                              handleCapaChange(idx, 'action', e.target.value)
                            }
                            className={cellTextareaCls}
                          />
                        </td>
                        <td className="border-r border-black px-1 py-1 align-middle">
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
                        <td className="px-1 py-1 align-middle">
                          <input
                            type="text"
                            disabled={isReadOnly}
                            value={row.date}
                            onChange={(e) =>
                              handleCapaChange(idx, 'date', e.target.value)
                            }
                            className={cellInputCls}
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
                    <col className="w-[50%]" />
                    <col className="w-[16%]" />
                    <col className="w-[16%]" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th
                        colSpan={4}
                        className="border-b border-black py-1 px-1 text-center text-[11px] font-bold"
                      >
                        VERIFICATION / CHECK POINT (Implementation of
                        countermeasures in process &amp; documentation with data)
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
                        className="border-b last:border-b-0 border-black"
                      >
                        <td className="border-r border-black px-1 py-1 text-center align-middle">
                          <textarea
                            rows={idx === 4 ? 2 : 1}
                            disabled={isReadOnly}
                            value={row.processDocument}
                            onChange={(e) =>
                              handleVerificationChange(
                                idx,
                                'processDocument',
                                e.target.value
                              )
                            }
                            className={`${cellTextareaCls} text-center`}
                          />
                        </td>
                        <td className="border-r border-black px-1 py-1 align-middle">
                          <textarea
                            rows={idx < 5 ? 3 : 1}
                            disabled={isReadOnly}
                            value={row.description}
                            onChange={(e) =>
                              handleVerificationChange(
                                idx,
                                'description',
                                e.target.value
                              )
                            }
                            className={`${cellTextareaCls} font-semibold`}
                          />
                        </td>
                        <td className="border-r border-black px-1 py-1 align-middle">
                          <input
                            type="text"
                            disabled={isReadOnly}
                            value={row.targetDate}
                            onChange={(e) =>
                              handleVerificationChange(
                                idx,
                                'targetDate',
                                e.target.value
                              )
                            }
                            className={cellInputCls}
                          />
                        </td>
                        <td className="px-1 py-1 align-middle">
                          <input
                            type="text"
                            disabled={isReadOnly}
                            value={row.status}
                            onChange={(e) =>
                              handleVerificationChange(
                                idx,
                                'status',
                                e.target.value
                              )
                            }
                            className={cellInputCls}
                          />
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
                      className="border-r border-black px-2 py-1.5 align-middle"
                    >
                      <textarea
                        rows={3}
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
                        updateSheet({ ...sheet, overallStatus: 'OPEN' })
                      }
                      className={`border-r border-black p-1.5 text-[10px] font-bold align-middle ${
                        !isReadOnly ? 'cursor-pointer' : ''
                      } ${
                        sheet.overallStatus === 'OPEN' ? 'bg-[#eef4ff]/60' : ''
                      }`}
                    >
                      OPEN – pending action verification
                    </td>
                    <td
                      rowSpan={2}
                      onClick={() =>
                        !isReadOnly &&
                        updateSheet({ ...sheet, overallStatus: 'CLOSED' })
                      }
                      className={`p-1.5 text-[10px] font-bold align-middle ${
                        !isReadOnly ? 'cursor-pointer' : ''
                      } ${
                        sheet.overallStatus === 'CLOSED'
                          ? 'bg-[#dcfce7]/60'
                          : ''
                      }`}
                    >
                      CLOSED – only after effectiveness evidence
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
                    <th className="border-r border-black py-1 px-1">
                      Revision No.
                    </th>
                    <th className="border-r border-black py-1 px-1">
                      Revision Details
                    </th>
                    <th className="border-r border-black py-1 px-1">
                      Revision Date
                    </th>
                    <th className="border-r border-black py-1 px-1">
                      Revised By
                    </th>
                    <th className="py-1 px-1">Approved By</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-black bg-[#ffff00]">
                    <td className="border-r border-black px-1 py-1 text-center">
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
                    <td className="border-r border-black px-1 py-1 text-center">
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
                        className={`${cellTextareaCls} text-center`}
                      />
                    </td>
                    <td className="border-r border-black px-1 py-1 text-center">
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
                    <td className="border-r border-black px-1 py-1 text-center">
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
                    <td className="px-1 py-1 text-center">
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

                  <tr className="border-b border-black">
                    <td className="border-r border-black px-1.5 py-1.5 align-middle">
                      <textarea
                        rows={3}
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
                        className={cellTextareaCls}
                      />
                    </td>
                    <td className="border-r border-black px-1.5 py-1.5 align-middle">
                      <textarea
                        rows={3}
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
                        className={cellTextareaCls}
                      />
                    </td>
                    <td className="border-r border-black px-1.5 py-1.5 align-middle">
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
                    <td className="border-r border-black px-1.5 py-1.5 align-middle">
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
                    <td className="px-1.5 py-1.5 align-middle">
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
                    <td
                      colSpan={2}
                      className="border-r border-black px-2 py-1.5"
                    >
                      <input
                        type="text"
                        disabled={isReadOnly}
                        value={sheet.preparedBy}
                        onChange={(e) =>
                          updateSheet({ ...sheet, preparedBy: e.target.value })
                        }
                        className={cellInputCls}
                      />
                    </td>
                    <td
                      colSpan={2}
                      className="border-r border-black bg-[#ffff00] px-2 py-1.5"
                    >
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
                    </td>
                    <td className="bg-[#ffff00] px-2 py-1.5">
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
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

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
