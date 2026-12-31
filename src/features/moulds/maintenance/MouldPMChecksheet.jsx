import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Lock as LockIcon,
  Plus,
  Printer,
  Save,
  Send,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import loginLogo from '../../../assets/images/login-logo.png';
import Modal from '../../../components/common/Modal';
import { useAuth } from '../../../context/AuthContext';
import { listMoulds } from '../services/mouldsApi';
import { listMouldSpareParts } from '../services/mouldSparePartsApi';
import {
  approveMouldPmInspection,
  extractMouldApiError,
  getMouldPmInspectionById,
  getMouldPmInspectionsBySchedule,
  getMouldPmScheduleById,
  listMouldPmTemplates,
  rejectMouldPmInspection,
  saveMouldPmDraft,
  submitMouldPmInspection,
  verifyMouldPmInspection,
} from '../services/mouldPmApi';
import {
  formatLocalIsoDate,
  isDateFutureLocal,
  MOULD_PM_STATUS_BADGE_STYLES,
  normalizeMouldPmFrequency,
} from './mouldPmData';

const TECHNICIAN_EDITABLE_STATUSES = [
  'Scheduled',
  'Draft',
  'Rejected by Engineer',
  'Rejected by Admin',
];

const MouldPMChecksheet = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { activeRole, user, hasPermission } = useAuth();

  const scheduleIdParam =
    searchParams.get('scheduleId') || searchParams.get('pmId');
  const inspectionIdParam = searchParams.get('inspectionId');
  const mouldIdParam = searchParams.get('mouldId');
  const freqParam = normalizeMouldPmFrequency(
    searchParams.get('frequency') || 'Quarterly'
  );
  const dateParam = searchParams.get('date') || formatLocalIsoDate(new Date());
  const pmCodeParam = searchParams.get('pmCode') || '';

  const normalizedRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const isAdmin = normalizedRole === 'admin';
  const isEngineer =
    normalizedRole === 'engineer' ||
    normalizedRole === 'maintenance engineer' ||
    normalizedRole === 'mould engineer';
  const isTechnician = normalizedRole === 'technician';
  const isProductionEngineer = normalizedRole === 'production engineer';

  const canViewPm =
    !isProductionEngineer &&
    (isAdmin ||
      isEngineer ||
      isTechnician ||
      hasPermission('pm.view_calendar') ||
      hasPermission('inspections.view'));

  const [schedule, setSchedule] = useState(null);
  const [inspection, setInspection] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [mouldInfo, setMouldInfo] = useState(null);
  const [mouldSpareParts, setMouldSpareParts] = useState([]);
  const [sparePartsRows, setSparePartsRows] = useState([]);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('');
  const [observations, setObservations] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [banner, setBanner] = useState(null);

  const [isSubmitConfirmOpen, setIsSubmitConfirmOpen] = useState(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [rejectError, setRejectError] = useState('');

  useEffect(() => {
    if (!canViewPm) return undefined;
    const controller = new AbortController();
    let isMounted = true;

    (async () => {
      setIsLoading(true);
      const [schedRes, inspRes, tmplRes, mouldsRes, spareRes] =
        await Promise.allSettled([
          scheduleIdParam
            ? getMouldPmScheduleById(scheduleIdParam, {
                signal: controller.signal,
              })
            : Promise.resolve(null),
          inspectionIdParam
            ? getMouldPmInspectionById(inspectionIdParam, {
                signal: controller.signal,
              })
            : scheduleIdParam
              ? getMouldPmInspectionsBySchedule(scheduleIdParam, {
                  signal: controller.signal,
                })
              : Promise.resolve([]),
          listMouldPmTemplates(freqParam, { signal: controller.signal }),
          listMoulds({ page: 1, pageSize: 500, signal: controller.signal }),
          listMouldSpareParts({
            page: 1,
            pageSize: 500,
            signal: controller.signal,
          }),
        ]);
      if (!isMounted || controller.signal.aborted) return;

      const loadedSchedule =
        schedRes.status === 'fulfilled' ? schedRes.value : null;
      setSchedule(loadedSchedule);

      let loadedInspection = null;
      if (inspRes.status === 'fulfilled') {
        if (Array.isArray(inspRes.value)) {
          loadedInspection = inspRes.value[0] || null;
        } else {
          loadedInspection = inspRes.value || null;
        }
      }
      setInspection(loadedInspection);
      if (loadedInspection?.startTime) setStartTime(loadedInspection.startTime);
      if (loadedInspection?.endTime) setEndTime(loadedInspection.endTime);
      setObservations(loadedInspection?.observations || '');

      if (tmplRes.status === 'fulfilled') {
        setTemplates(tmplRes.value || []);
      }

      const allMoulds =
        mouldsRes.status === 'fulfilled' ? mouldsRes.value.items || [] : [];
      const targetMouldId =
        loadedInspection?.mouldId ??
        loadedSchedule?.mouldId ??
        (mouldIdParam ? Number(mouldIdParam) : null);
      const matched =
        allMoulds.find((m) => Number(m.id) === Number(targetMouldId)) || null;
      setMouldInfo(matched);

      if (spareRes.status === 'fulfilled') {
        setMouldSpareParts(spareRes.value.items || []);
      }

      if (Array.isArray(loadedInspection?.spareParts)) {
        setSparePartsRows(
          loadedInspection.spareParts.map((sp) => ({
            part_id: String(sp.part_id ?? ''),
            quantity_used: String(sp.quantity_used ?? 1),
          }))
        );
      }

      setIsLoading(false);
    })();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [canViewPm, scheduleIdParam, inspectionIdParam, mouldIdParam, freqParam]);

  if (!canViewPm) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-10 text-center max-w-xl mx-auto mt-6">
        <ShieldAlert className="w-8 h-8 text-[#b91c1c] mx-auto mb-3" />
        <h3 className="text-lg font-extrabold text-[#0f172a]">
          Access Restricted
        </h3>
        <p className="text-xs text-[#64748b] mt-1">
          Only Admin, Engineer, and Technician roles can view Mould PM
          checksheets.
        </p>
      </div>
    );
  }

  const effectiveScheduleId =
    inspection?.scheduleId ??
    schedule?.scheduleId ??
    (scheduleIdParam ? Number(scheduleIdParam) : null);
  const effectiveFreq =
    inspection?.frequency === 'Yearly' ||
    schedule?.frequency === 'Yearly' ||
    freqParam === 'Yearly'
      ? 'Yearly'
      : 'Quarterly';
  const effectiveStatus =
    inspection?.status || schedule?.status || 'Scheduled';
  const effectiveDate =
    inspection?.inspectionDate || schedule?.scheduledDate || dateParam;
  const isFutureDate = isDateFutureLocal(effectiveDate);

  const canTechnicianEdit =
    isTechnician &&
    !isFutureDate &&
    TECHNICIAN_EDITABLE_STATUSES.includes(effectiveStatus);
  const canEngineerReview =
    isEngineer && effectiveStatus === 'Submitted for Engineer Review';
  const canAdminApprove =
    isAdmin && effectiveStatus === 'Pending Admin Approval';

  const displayMouldName =
    inspection?.mouldName ||
    schedule?.mouldName ||
    mouldInfo?.mouldName ||
    'Select Mould';
  const displayPartNo =
    inspection?.partNo ||
    schedule?.partNo ||
    mouldInfo?.partNo ||
    (mouldIdParam ? `Mould #${mouldIdParam}` : '—');
  const displayPmCode =
    inspection?.pmCode || schedule?.pmCode || pmCodeParam || `${effectiveFreq} PM`;

  const buildDraftPayload = () => ({
    ...(inspection?.inspectionId
      ? { inspection_id: inspection.inspectionId }
      : {}),
    schedule_id: effectiveScheduleId,
    inspection_date: effectiveDate,
    start_time: startTime || null,
    end_time: endTime || null,
    observations: observations.trim() || null,
    spare_parts: sparePartsRows
      .filter((r) => Number(r.part_id) > 0 && Number(r.quantity_used) > 0)
      .map((r) => ({
        part_id: Number(r.part_id),
        quantity_used: Number(r.quantity_used),
      })),
  });

  const handleSaveDraft = async () => {
    if (!effectiveScheduleId || actionBusy) return;
    setActionBusy(true);
    setBanner(null);
    try {
      const res = await saveMouldPmDraft(buildDraftPayload());
      if (res.inspection) setInspection(res.inspection);
      setBanner({
        type: 'success',
        message: res.message || `${effectiveFreq} Mould PM draft saved.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractMouldApiError(
          err,
          `Failed to save ${effectiveFreq} PM draft.`
        ),
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmSubmit = async () => {
    if (!effectiveScheduleId || actionBusy) return;
    setIsSubmitConfirmOpen(false);
    setActionBusy(true);
    setBanner(null);
    try {
      const draftRes = await saveMouldPmDraft(buildDraftPayload());
      const targetId =
        draftRes.inspection?.inspectionId ?? inspection?.inspectionId;
      if (!targetId) {
        throw new Error('Could not initialize Mould PM inspection record.');
      }
      const submitRes = await submitMouldPmInspection(targetId);
      if (submitRes.inspection) setInspection(submitRes.inspection);
      setBanner({
        type: 'success',
        message:
          submitRes.message ||
          `${effectiveFreq} Mould PM checksheet submitted for Engineer review.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractMouldApiError(
          err,
          `Failed to submit ${effectiveFreq} Mould PM checksheet.`
        ),
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleEngineerVerify = async () => {
    if (!inspection?.inspectionId || actionBusy) return;
    setActionBusy(true);
    setBanner(null);
    try {
      const res = await verifyMouldPmInspection(inspection.inspectionId);
      if (res.inspection) setInspection(res.inspection);
      setBanner({
        type: 'success',
        message:
          res.message ||
          `${effectiveFreq} Mould PM checksheet verified and sent for Admin approval.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractMouldApiError(
          err,
          `Failed to verify ${effectiveFreq} Mould PM checksheet.`
        ),
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleAdminApprove = async () => {
    if (!inspection?.inspectionId || actionBusy) return;
    setActionBusy(true);
    setBanner(null);
    try {
      const res = await approveMouldPmInspection(inspection.inspectionId);
      if (res.inspection) setInspection(res.inspection);
      setBanner({
        type: 'success',
        message:
          res.message ||
          `${effectiveFreq} Mould PM checksheet approved and closed.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractMouldApiError(
          err,
          `Failed to approve ${effectiveFreq} Mould PM checksheet.`
        ),
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmReject = async () => {
    if (!inspection?.inspectionId || actionBusy) return;
    if (!rejectRemarks.trim()) {
      setRejectError('Please enter rejection remarks.');
      return;
    }
    setIsRejectModalOpen(false);
    setActionBusy(true);
    setBanner(null);
    try {
      const res = await rejectMouldPmInspection(
        inspection.inspectionId,
        rejectRemarks.trim()
      );
      if (res.inspection) setInspection(res.inspection);
      setRejectRemarks('');
      setBanner({
        type: 'success',
        message:
          res.message ||
          `${effectiveFreq} Mould PM checksheet rejected and returned to Technician.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        message: extractMouldApiError(
          err,
          `Failed to reject ${effectiveFreq} Mould PM checksheet.`
        ),
      });
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Action Toolbar */}
      <div className="print:hidden bg-white rounded-2xl border border-[#edf1f7] px-5 py-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => navigate('/moulds/pm/calendar')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#d6deeb] bg-white hover:border-[#059669] hover:text-[#059669] text-[#334155] text-xs font-bold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>PM Schedule</span>
          </button>

          <span className="px-2.5 py-1 rounded-lg bg-[#ecfdf5] border border-[#a7f3d0] text-[#047857] text-xs font-extrabold">
            {displayPmCode}
          </span>

          <span
            className={`px-2.5 py-1 rounded-lg border text-xs font-bold ${
              MOULD_PM_STATUS_BADGE_STYLES[effectiveStatus] ||
              'bg-[#f8fafc] border-[#cbd5e1] text-[#475569]'
            }`}
          >
            {effectiveStatus}
          </span>

          <span className="text-xs font-bold text-[#0f172a]">
            {displayPartNo} — {displayMouldName}
          </span>

          <span className="px-2.5 py-0.5 rounded-full bg-[#ecfdf5] text-[#059669] text-[11px] font-extrabold">
            {effectiveFreq} Maintenance
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isFutureDate && (
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#f1f5f9] text-[#64748b] text-xs font-bold">
              <LockIcon className="w-3.5 h-3.5" />
              <span>Future Cycle Locked</span>
            </span>
          )}

          {canTechnicianEdit && (
            <>
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#d6deeb] bg-white hover:border-[#059669] hover:text-[#059669] disabled:opacity-60 text-[#334155] text-xs font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Draft</span>
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setIsSubmitConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-60 text-white text-xs font-bold shadow-[0_6px_16px_rgba(5,150,105,0.22)] cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit Checksheet</span>
              </button>
            </>
          )}

          {canEngineerReview && (
            <>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => {
                  setRejectRemarks('');
                  setRejectError('');
                  setIsRejectModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#fecaca] bg-[#fff5f5] hover:bg-[#feeceb] text-[#b91c1c] text-xs font-bold cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Reject Checksheet</span>
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleEngineerVerify}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Submit to Admin</span>
              </button>
            </>
          )}

          {canAdminApprove && (
            <>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => {
                  setRejectRemarks('');
                  setRejectError('');
                  setIsRejectModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#fecaca] bg-[#fff5f5] hover:bg-[#feeceb] text-[#b91c1c] text-xs font-bold cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Reject Checksheet</span>
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleAdminApprove}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-xs font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Approve &amp; Close</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#f1f5f9] hover:bg-[#e2e8f0] text-[#334155] text-xs font-bold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>
        </div>
      </div>

      {inspection?.rejectionRemarks &&
        (effectiveStatus === 'Rejected by Engineer' ||
          effectiveStatus === 'Rejected by Admin') && (
          <div className="print:hidden rounded-2xl border border-red-200 bg-[#feeceb] px-5 py-3 text-xs font-semibold text-[#b91c1c] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              <strong>Rejection Remarks:</strong> {inspection.rejectionRemarks}
            </span>
          </div>
        )}

      {banner && (
        <div
          className={`print:hidden rounded-2xl border px-5 py-3 flex items-center justify-between gap-3 text-xs font-semibold ${
            banner.type === 'error'
              ? 'bg-[#feeceb] border-red-200 text-[#b91c1c]'
              : 'bg-[#ecfdf5] border-[#a7f3d0] text-[#047857]'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="font-bold opacity-75 hover:opacity-100 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* STD/MNT/F06 Style Mould Quarterly / Yearly PM Checksheet Shell */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] p-4 sm:p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-x-auto">
        {isLoading ? (
          <div className="py-16 text-center text-xs font-semibold text-[#64748b] flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#059669]" />
            <span>Loading Mould {effectiveFreq} PM Checksheet...</span>
          </div>
        ) : (
          <div className="min-w-[960px] border-2 border-black text-black bg-white">
            {/* Header Grid */}
            <div className="grid grid-cols-12 border-b border-black">
              <div className="col-span-2 border-r border-black p-2.5 flex items-center justify-center">
                <img
                  src={loginLogo}
                  alt="Sanko Gosei Logo"
                  className="max-h-12 w-auto object-contain"
                />
              </div>
              <div className="col-span-7 border-r border-black flex flex-col justify-center text-center">
                <div className="px-3 py-1.5 border-b border-black text-sm font-extrabold uppercase tracking-wide">
                  SANKO GOSEI TECHNOLOGY INDIA PVT LTD
                </div>
                <div className="px-3 py-1.5 bg-[#f8fafc] text-sm font-black uppercase tracking-wider">
                  PREVENTIVE MAINTENANCE CHECK LIST FOR MOULDS ({effectiveFreq})
                </div>
              </div>
              <div className="col-span-3 text-[11px] font-bold flex flex-col justify-between">
                <div className="px-2.5 py-1 border-b border-black">
                  Doc. No.- STD/MNT/F06
                </div>
                <div className="px-2.5 py-1 border-b border-black">
                  Frequency - {effectiveFreq}
                </div>
                <div className="px-2.5 py-1">Rev. No.- 00</div>
              </div>
            </div>

            {/* Mould & Inspection Metadata Row */}
            <div className="grid grid-cols-12 border-b border-black text-xs bg-[#f8fafc]">
              <div className="col-span-4 px-3 py-2 border-r border-black">
                <span className="font-bold text-[#475569]">Mould Name: </span>
                <span className="font-extrabold text-black">
                  {displayMouldName}
                </span>
              </div>
              <div className="col-span-3 px-3 py-2 border-r border-black">
                <span className="font-bold text-[#475569]">Part No: </span>
                <span className="font-extrabold text-black">
                  {displayPartNo}
                </span>
              </div>
              <div className="col-span-2 px-3 py-2 border-r border-black">
                <span className="font-bold text-[#475569]">Date: </span>
                <span className="font-extrabold text-black">
                  {effectiveDate}
                </span>
              </div>
              <div className="col-span-3 px-3 py-1.5 flex items-center gap-2">
                <label className="text-[11px] font-bold text-[#475569]">
                  Time:
                </label>
                <input
                  type="time"
                  disabled={!canTechnicianEdit}
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="px-1 py-0.5 text-xs font-bold bg-white border border-[#cbd5e1] rounded disabled:bg-transparent disabled:border-transparent"
                />
                <span>–</span>
                <input
                  type="time"
                  disabled={!canTechnicianEdit}
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="px-1 py-0.5 text-xs font-bold bg-white border border-[#cbd5e1] rounded disabled:bg-transparent disabled:border-transparent"
                />
              </div>
            </div>

            {/* Empty Checkpoint Area (when templates === []) */}
            {templates.length === 0 ? (
              <div className="py-14 px-6 text-center border-b border-black bg-[#f8fafc]/60">
                <div className="w-12 h-12 rounded-2xl bg-[#ecfdf5] text-[#059669] flex items-center justify-center mx-auto mb-3">
                  <ClipboardList className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-extrabold text-[#0f172a]">
                  No Quarterly / Yearly checksheet checkpoints configured yet.
                </h4>
                <p className="text-xs text-[#64748b] mt-1 max-w-md mx-auto">
                  Checkpoints will render automatically once configured in{' '}
                  <code>moulds_pm_checksheet_templates</code>.
                </p>
              </div>
            ) : null}

            {/* General Observations Row */}
            <div className="flex flex-col sm:flex-row border-b border-black text-xs">
              <div className="px-3 py-2.5 sm:w-[22%] sm:border-r border-black bg-[#f8fafc] font-extrabold uppercase tracking-wide flex items-center">
                OBSERVATIONS :
              </div>
              <div className="flex-1 p-2.5">
                <textarea
                  rows={2}
                  disabled={!canTechnicianEdit}
                  value={observations}
                  onChange={(e) => setObservations(e.target.value)}
                  placeholder={
                    canTechnicianEdit
                      ? 'Optional general observations or notes...'
                      : 'None'
                  }
                  className="w-full p-2 rounded-lg border border-[#cbd5e1] bg-white text-xs text-black disabled:bg-transparent disabled:border-transparent resize-none"
                />
              </div>
            </div>

            {/* Mould Spare Parts Used Section */}
            <div className="flex flex-col sm:flex-row border-b border-black text-xs">
              <div className="px-3 py-2.5 sm:w-[22%] sm:border-r border-black bg-[#f8fafc] font-extrabold uppercase tracking-wide flex items-center">
                MOULD SPARE PARTS USED :
              </div>
              <div className="flex-1 p-3 space-y-2">
                {canTechnicianEdit ? (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#475569]">
                        Select Mould Spare Parts consumed during {effectiveFreq}{' '}
                        PM (optional):
                      </span>
                      <button
                        type="button"
                        disabled={mouldSpareParts.length === 0}
                        onClick={() =>
                          setSparePartsRows((prev) => [
                            ...prev,
                            { part_id: '', quantity_used: '1' },
                          ])
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#ecfdf5] hover:bg-[#d1fae5] disabled:opacity-50 text-[#047857] text-[11px] font-bold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Add Part</span>
                      </button>
                    </div>
                    {sparePartsRows.length === 0 ? (
                      <p className="text-[11px] text-[#64748b] italic">
                        No spare parts added.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {sparePartsRows.map((row, idx) => (
                          <div
                            key={`pm-sp-${idx}`}
                            className="flex items-center gap-2"
                          >
                            <select
                              value={row.part_id}
                              onChange={(e) =>
                                setSparePartsRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, part_id: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="flex-1 h-8 px-2 rounded-lg border border-[#cbd5e1] bg-white text-xs font-semibold"
                            >
                              <option value="">
                                Select Mould Spare Part...
                              </option>
                              {mouldSpareParts.map((sp) => (
                                <option key={sp.part_id} value={sp.part_id}>
                                  {sp.partCode} — {sp.partName} (Avail:{' '}
                                  {sp.availableStock})
                                </option>
                              ))}
                            </select>
                            <input
                              type="number"
                              min="1"
                              value={row.quantity_used}
                              onChange={(e) =>
                                setSparePartsRows((prev) =>
                                  prev.map((r, i) =>
                                    i === idx
                                      ? { ...r, quantity_used: e.target.value }
                                      : r
                                  )
                                )
                              }
                              className="w-20 h-8 px-2 rounded-lg border border-[#cbd5e1] bg-white text-xs font-bold text-center"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setSparePartsRows((prev) =>
                                  prev.filter((_, i) => i !== idx)
                                )
                              }
                              className="h-8 px-2 rounded-lg border border-[#fecaca] text-[#b91c1c] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <span className="text-xs text-[#475569] font-medium">
                    {inspection?.spareParts?.length > 0
                      ? inspection.spareParts
                          .map(
                            (sp) =>
                              `${sp.part_name || `Part #${sp.part_id}`} × ${sp.quantity_used}`
                          )
                          .join(', ')
                      : 'None'}
                  </span>
                )}
              </div>
            </div>

            {/* Prepared / Checked / Approved Sign-off Footer */}
            <div className="grid grid-cols-3 text-xs">
              <div className="p-3 border-r border-black">
                <div className="text-[10px] font-bold uppercase text-[#64748b]">
                  Prepared By (Technician)
                </div>
                <div className="font-extrabold mt-1">
                  {inspection?.performedBy || 'Pending Technician'}
                </div>
              </div>
              <div className="p-3 border-r border-black">
                <div className="text-[10px] font-bold uppercase text-[#64748b]">
                  Checked By (Engineer)
                </div>
                <div className="font-extrabold mt-1">
                  {inspection?.verifiedBy || 'Pending Engineer'}
                </div>
              </div>
              <div className="p-3">
                <div className="text-[10px] font-bold uppercase text-[#64748b]">
                  Approved By (Admin)
                </div>
                <div className="font-extrabold mt-1">
                  {inspection?.approvedBy || 'Pending Admin'}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Confirm Submit Modal */}
      <Modal
        isOpen={isSubmitConfirmOpen}
        onClose={() => !actionBusy && setIsSubmitConfirmOpen(false)}
        title="Confirm PM Checksheet Submission"
        subtitle={`${displayPmCode} • ${displayPartNo} (${effectiveFreq})`}
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-4 text-xs">
          <p className="text-[#334155] font-medium leading-relaxed">
            Submit this {effectiveFreq} Mould PM checksheet for Engineer review?
            Once submitted, it will be locked for editing until reviewed.
          </p>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
            <button
              type="button"
              onClick={() => setIsSubmitConfirmOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleConfirmSubmit}
              className="px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] text-white font-bold cursor-pointer"
            >
              Confirm Submit
            </button>
          </div>
        </div>
      </Modal>

      {/* Reject Checksheet Modal */}
      <Modal
        isOpen={isRejectModalOpen}
        onClose={() => !actionBusy && setIsRejectModalOpen(false)}
        title="Reject Mould PM Checksheet"
        subtitle="Provide remarks so the Technician can rework and resubmit"
        maxWidth="max-w-md"
      >
        <div className="p-6 space-y-4 text-xs">
          {rejectError && (
            <div className="p-3 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] font-bold">
              {rejectError}
            </div>
          )}
          <div>
            <label className="block font-bold text-[#334155] mb-1.5">
              Rejection Remarks <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={3}
              value={rejectRemarks}
              onChange={(e) => {
                setRejectError('');
                setRejectRemarks(e.target.value);
              }}
              placeholder="Explain what needs to be corrected..."
              className="w-full p-3 rounded-xl border border-[#d6deeb] bg-[#f8fafc] text-xs font-medium"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#f1f5f9]">
            <button
              type="button"
              onClick={() => setIsRejectModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-[#d6deeb] font-bold text-[#475569] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleConfirmReject}
              className="px-4 py-2 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold cursor-pointer"
            >
              Confirm Reject
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default MouldPMChecksheet;
