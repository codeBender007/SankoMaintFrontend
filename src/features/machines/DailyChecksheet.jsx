import { useEffect, useState } from 'react';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Printer,
  RotateCcw,
  Save,
  Send,
  CheckCircle2,
  XCircle,
  History,
} from 'lucide-react';
import loginLogo from '../../assets/images/login-logo.png';
import { useMachines } from '../../context/MachineContext';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { extractInspectionApiError } from './inspectionApiService';
import StatusBadge from '../../components/common/StatusBadge';
import {
  CHECKSHEET_META,
  OBSERVATION_ROW_NUMBERS,
  CHECKSHEET_DAYS,
  getChecksheetDataForFrequency,
  getChecksheetTitleForFrequency,
} from './checksheetData';
import {
  CHECKSHEET_STATUS_VARIANTS,
  getMachineChecksheetPermissions,
  createEmptyChecksheetDraft,
  summarizeChecksheetMarks,
} from './checksheetService';
import {
  FREQUENCY_BADGE_VARIANTS,
  isSameTechnician,
} from './inspectionScheduleService';

const MARK_SEQUENCE = ['', 'OK', 'NG', 'NA'];

const renderMarkSymbol = (mark) => {
  if (mark === 'OK') {
    return <span className="font-bold text-[#15803d]">✓</span>;
  }
  if (mark === 'NG') {
    return (
      <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full border border-[#b91c1c] text-[9px] font-bold text-[#b91c1c] leading-none">
        ✕
      </span>
    );
  }
  if (mark === 'NA') {
    return <span className="font-bold text-[#475569]">—</span>;
  }
  return null;
};

const DailyChecksheet = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    machines,
    machineChecksheets,
    inspectionTasks,
    fetchInspectionById,
    saveChecksheetDraft,
    submitMachineChecksheet,
    engineerApproveChecksheet,
    adminApproveChecksheet,
    rejectInspectionChecksheet,
  } = useMachines();
  const { activeRole, user, hasPermission } = useAuth();

  const perms = getMachineChecksheetPermissions(
    hasPermission,
    activeRole || user?.role || user?.roleName || ''
  );

  const recordIdParam = searchParams.get('recordId') || '';
  const startNewParam = searchParams.get('new') === '1';
  const taskIdParam = searchParams.get('taskId') || '';
  const scheduleIdParam = searchParams.get('scheduleId') || '';
  const frequencyParam = searchParams.get('frequency') || '';
  const dueDateParam = searchParams.get('dueDate') || '';
  const queryMachineId = searchParams.get('id') || location.state?.machine?.id || '';

  const explicitRecord = recordIdParam
    ? machineChecksheets.find((r) => r.recordId === recordIdParam) || null
    : null;

  const taskLinkedRecord =
    !explicitRecord && taskIdParam
      ? machineChecksheets.find((r) => r.taskId === taskIdParam) || null
      : null;

  const scheduledTask = taskIdParam
    ? inspectionTasks.find((t) => t.taskId === taskIdParam) || null
    : explicitRecord?.taskId
      ? inspectionTasks.find((t) => t.taskId === explicitRecord.taskId) || null
      : null;

  const resolvedMachineId =
    explicitRecord?.machineId ||
    taskLinkedRecord?.machineId ||
    scheduledTask?.machineId ||
    queryMachineId;
  const selectedMachine =
    machines.find((m) => m.id === resolvedMachineId) ||
    location.state?.machine ||
    (explicitRecord
      ? {
        id: explicitRecord.machineId,
        name: explicitRecord.machineName,
        equipmentType: explicitRecord.equipmentType,
        line: explicitRecord.line,
      }
      : machines[0] || null);

  const machineId = selectedMachine?.id || '';

  const activeMachineRecord =
    !explicitRecord && !taskLinkedRecord && !taskIdParam && !startNewParam && machineId
      ? machineChecksheets.find((r) => {
        if (r.machineId !== machineId || r.status === 'Closed') return false;
        if (r.status === 'Draft' && !perms.canFillAndSubmit) return false;
        return true;
      }) || null
      : null;

  const latestClosedMachineRecord =
    !explicitRecord &&
      !taskLinkedRecord &&
      !taskIdParam &&
      !activeMachineRecord &&
      !startNewParam &&
      !perms.canFillAndSubmit &&
      machineId
      ? machineChecksheets.find(
        (r) => r.machineId === machineId && r.status === 'Closed'
      ) || null
      : null;

  const persistedRecord =
    explicitRecord ||
    taskLinkedRecord ||
    activeMachineRecord ||
    latestClosedMachineRecord;

  const activeScheduleMeta =
    taskIdParam || scheduledTask || persistedRecord?.taskId
      ? {
        taskId: persistedRecord?.taskId || scheduledTask?.taskId || taskIdParam,
        scheduleId:
          persistedRecord?.scheduleId ||
          scheduledTask?.scheduleId ||
          scheduleIdParam,
        frequency:
          persistedRecord?.frequency ||
          scheduledTask?.frequency ||
          frequencyParam,
        scheduledDueDate:
          persistedRecord?.scheduledDueDate ||
          scheduledTask?.scheduledDueDate ||
          dueDateParam,
        technicianName:
          persistedRecord?.assignedTechnician ||
          scheduledTask?.technicianName ||
          '',
        technicianCode:
          persistedRecord?.assignedTechnicianCode ||
          scheduledTask?.technicianCode ||
          '',
        technicianId:
          persistedRecord?.assignedTechnicianId ||
          scheduledTask?.technicianId ||
          null,
      }
      : null;

  const activeFrequency =
    activeScheduleMeta?.frequency || persistedRecord?.frequency || frequencyParam || '';

  const { items: visibleChecksheetItems, trackingGroups: visibleTrackingGroups } =
    getChecksheetDataForFrequency(activeFrequency);

  const { notify } = useNotifications();
  const draftSlotKey =
    persistedRecord?.recordId ||
    (activeScheduleMeta?.taskId
      ? `task-${activeScheduleMeta.taskId}`
      : `new-${machineId || 'default'}`);
  const [workingEdits, setWorkingEdits] = useState({});
  const [remarksByRecord, setRemarksByRecord] = useState({});
  const [validationError, setValidationError] = useState('');

  const targetInspectionId = recordIdParam || scheduleIdParam || taskIdParam || '';
  useEffect(() => {
    if (!targetInspectionId) return undefined;
    let active = true;
    fetchInspectionById(targetInspectionId).catch((err) => {
      if (active) {
        setValidationError(
          extractInspectionApiError(
            err,
            'Unable to load inspection checksheet from server.'
          )
        );
      }
    });
    return () => {
      active = false;
    };
  }, [targetInspectionId, fetchInspectionById]);

  const baseSheet =
    persistedRecord ||
    createEmptyChecksheetDraft(selectedMachine, undefined, activeScheduleMeta);
  const currentSheet = workingEdits[draftSlotKey]
    ? {
      ...baseSheet,
      ...workingEdits[draftSlotKey],
      machineId: selectedMachine?.id || baseSheet.machineId,
      machineName: selectedMachine?.name || baseSheet.machineName,
    }
    : {
      ...baseSheet,
      frequency: baseSheet.frequency || activeFrequency,
      machineId: selectedMachine?.id || baseSheet.machineId,
      machineName: selectedMachine?.name || baseSheet.machineName,
    };

  const currentStatus = persistedRecord ? persistedRecord.status : 'Draft';
  const assignedLabel = String(activeScheduleMeta?.technicianName || '')
    .trim()
    .toLowerCase();
  const isPoolAssigned =
    !assignedLabel ||
    assignedLabel === 'all engineers' ||
    assignedLabel === 'all technicians' ||
    assignedLabel === 'assigned technician' ||
    assignedLabel === 'unassigned';
  const isAssignedToCurrentTechnician =
    isPoolAssigned || !activeScheduleMeta?.technicianCode
      ? true
      : isSameTechnician(
        {
          technicianName: activeScheduleMeta.technicianName,
          technicianCode: activeScheduleMeta.technicianCode,
        },
        user
      );
  const isRejectedStatus =
    currentStatus === 'Rejected by Engineer' ||
    currentStatus === 'Rejected by Admin' ||
    currentStatus === 'Rejected';
  const isTechnicianEditable =
    perms.canFillAndSubmit &&
    (currentStatus === 'Draft' ||
      currentStatus === 'Rework Required' ||
      isRejectedStatus) &&
    isAssignedToCurrentTechnician;
  const canPerformEngineerReview =
    perms.canEngineerReview && currentStatus === 'Submitted';
  const canPerformAdminApproval =
    perms.canAdminApprove &&
    (currentStatus === 'Engineer Approved' ||
      (currentStatus === 'Submitted' &&
        currentSheet.rejectedByRole === 'Admin'));

  const remarksKey = currentSheet.recordId || draftSlotKey;
  const engineerRemarksInput =
    remarksByRecord[remarksKey]?.engineerRemarks ?? currentSheet.engineerRemarks ?? '';
  const adminRemarksInput =
    remarksByRecord[remarksKey]?.adminRemarks ?? currentSheet.adminRemarks ?? '';

  const setRoleRemark = (field, value) => {
    setValidationError('');
    setRemarksByRecord((prev) => ({
      ...prev,
      [remarksKey]: {
        engineerRemarks: engineerRemarksInput,
        adminRemarks: adminRemarksInput,
        [field]: value,
      },
    }));
  };

  const updateWorkingSheet = (updater) => {
    if (!isTechnicianEditable) return;
    setValidationError('');
    setWorkingEdits((prev) => {
      const latest = prev[draftSlotKey]
        ? { ...baseSheet, ...prev[draftSlotKey] }
        : { ...baseSheet };
      return {
        ...prev,
        [draftSlotKey]: updater(latest),
      };
    });
  };

  const handleToggleCell = (sNo, day) => {
    if (!isTechnicianEditable) return;
    const cellKey = `${sNo}-${day}`;
    updateWorkingSheet((sheet) => {
      const currentVal = sheet.marks[cellKey] || '';
      const nextIndex = (MARK_SEQUENCE.indexOf(currentVal) + 1) % MARK_SEQUENCE.length;
      return {
        ...sheet,
        marks: {
          ...sheet.marks,
          [cellKey]: MARK_SEQUENCE[nextIndex],
        },
      };
    });
  };

  const handleInitialChange = (field, day, value) => {
    updateWorkingSheet((sheet) => ({
      ...sheet,
      [field]: {
        ...sheet[field],
        [day]: value.slice(0, 4),
      },
    }));
  };

  const handleObservationChange = (rowNum, colKey, value) => {
    const obsKey = `${rowNum}-${colKey}`;
    updateWorkingSheet((sheet) => ({
      ...sheet,
      observations: {
        ...sheet.observations,
        [obsKey]: value,
      },
    }));
  };

  const handleRevisionChange = (rowIndex, field, value) => {
    updateWorkingSheet((sheet) => ({
      ...sheet,
      revisions: sheet.revisions.map((rev, idx) =>
        idx === rowIndex ? { ...rev, [field]: value } : rev
      ),
    }));
  };

  const buildSheetSearchParams = (nextRecordId) => {
    const nextParams = { id: machineId };
    if (nextRecordId) nextParams.recordId = nextRecordId;
    if (activeScheduleMeta?.taskId) nextParams.taskId = activeScheduleMeta.taskId;
    if (activeScheduleMeta?.scheduleId) {
      nextParams.scheduleId = activeScheduleMeta.scheduleId;
    }
    if (activeFrequency) nextParams.frequency = activeFrequency;
    if (activeScheduleMeta?.scheduledDueDate) {
      nextParams.dueDate = activeScheduleMeta.scheduledDueDate;
    }
    return nextParams;
  };

  const handleResetSheet = () => {
    if (!isTechnicianEditable) return;
    const fresh = createEmptyChecksheetDraft(
      selectedMachine,
      currentSheet.inspectionDate,
      activeScheduleMeta
    );
    setWorkingEdits((prev) => ({
      ...prev,
      [draftSlotKey]: {
        ...fresh,
        recordId: persistedRecord?.recordId || null,
        status: 'Draft',
      },
    }));
    setValidationError('');
  };

  const handleSaveDraft = async () => {
    if (!isTechnicianEditable) return;
    setValidationError('');
    try {
      const saved = await saveChecksheetDraft(currentSheet, user);
      setWorkingEdits((prev) => {
        const next = { ...prev };
        delete next[draftSlotKey];
        return next;
      });
      if (saved?.recordId && saved.recordId !== recordIdParam) {
        setSearchParams(buildSheetSearchParams(saved.recordId));
      }
      notify({
        type: 'info',
        title: 'Checksheet Draft Saved',
        message: `Draft saved (${saved?.recordId || 'Draft'}) for ${currentSheet.machineId || 'Machine'}.`,
        route: '/pm/calendar?tab=inspection',
      });
    } catch (err) {
      setValidationError(
        extractInspectionApiError(err, 'Unable to save inspection draft.')
      );
    }
  };

  const handleSubmitChecksheet = async () => {
    if (!isTechnicianEditable) return;
    if (visibleChecksheetItems.length === 0) {
      setValidationError(
        `No checklist points are configured for ${activeFrequency || 'this'} inspection.`
      );
      return;
    }
    const visibleSNoSet = new Set(visibleChecksheetItems.map((item) => String(item.sNo)));
    const visibleMarks = Object.fromEntries(
      Object.entries(currentSheet.marks || {}).filter(([key]) =>
        visibleSNoSet.has(key.split('-')[0])
      )
    );
    const markSummary = summarizeChecksheetMarks(visibleMarks);
    if (markSummary.totalMarked === 0) {
      setValidationError(
        'Please mark at least one checkpoint in the checksheet grid before submitting.'
      );
      return;
    }

    setValidationError('');
    try {
      const submitted = await submitMachineChecksheet(currentSheet, user);
      setWorkingEdits((prev) => {
        const next = { ...prev };
        delete next[draftSlotKey];
        return next;
      });
      if (submitted?.recordId) {
        setSearchParams(buildSheetSearchParams(submitted.recordId));
      }
      notify({
        type: 'success',
        title: 'Inspection Checksheet Submitted',
        message: `Checksheet ${submitted?.recordId || ''} submitted for Engineer review.`,
        roles: ['Technician', 'Engineer'],
        route: '/maintenance/history?tab=inspection',
      });
    } catch (err) {
      setValidationError(
        extractInspectionApiError(err, 'Unable to submit inspection checksheet.')
      );
    }
  };

  const handleEngineerApprove = async () => {
    if (!canPerformEngineerReview || !currentSheet.recordId) return;
    setValidationError('');
    try {
      await engineerApproveChecksheet(
        currentSheet.recordId,
        engineerRemarksInput,
        user
      );
      notify({
        type: 'success',
        title: 'Checksheet Approved by Engineer',
        message: `Checksheet ${currentSheet.recordId} approved by Engineer and sent for Admin final approval.`,
        roles: ['Engineer', 'Admin'],
        route: '/maintenance/history?tab=inspection',
      });
    } catch (err) {
      setValidationError(
        extractInspectionApiError(err, 'Unable to complete Engineer review.')
      );
    }
  };

  const handleEngineerReject = async () => {
    if (!canPerformEngineerReview || !currentSheet.recordId) return;
    setValidationError('');
    try {
      await rejectInspectionChecksheet(
        currentSheet.recordId,
        'Engineer',
        engineerRemarksInput,
        user
      );
      notify({
        type: 'warning',
        title: 'Inspection Checksheet Rejected by Engineer',
        message: `Checksheet ${currentSheet.recordId} rejected by Engineer and reopened for Technician re-submission.`,
        roles: ['Technician', 'Engineer'],
        route: '/pm/calendar?tab=inspection',
      });
    } catch (err) {
      setValidationError(
        extractInspectionApiError(
          err,
          'Unable to reject inspection checksheet (backend /api/inspections/{id}/reject endpoint may not be implemented yet).'
        )
      );
    }
  };

  const handleAdminReject = async () => {
    if (!canPerformAdminApproval || !currentSheet.recordId) return;
    setValidationError('');
    try {
      await rejectInspectionChecksheet(
        currentSheet.recordId,
        'Admin',
        adminRemarksInput,
        user
      );
      notify({
        type: 'warning',
        title: 'Inspection Checksheet Rejected by Admin',
        message: `Checksheet ${currentSheet.recordId} rejected by Admin and reopened for Technician re-submission.`,
        roles: ['Admin', 'Engineer', 'Technician'],
        route: '/pm/calendar?tab=inspection',
      });
    } catch (err) {
      setValidationError(
        extractInspectionApiError(
          err,
          'Unable to reject inspection checksheet (backend /api/inspections/{id}/reject endpoint may not be implemented yet).'
        )
      );
    }
  };

  const handleAdminApproveClose = async () => {
    if (!canPerformAdminApproval || !currentSheet.recordId) return;
    setValidationError('');
    try {
      await adminApproveChecksheet(
        currentSheet.recordId,
        adminRemarksInput,
        user
      );
      notify({
        type: 'success',
        title: 'Checksheet Approved & Closed',
        message: `Checksheet ${currentSheet.recordId} approved and closed.`,
        roles: ['Admin', 'Engineer', 'Technician'],
        route: '/maintenance/history?tab=inspection',
      });
    } catch (err) {
      setValidationError(
        extractInspectionApiError(
          err,
          'Unable to approve and close inspection checksheet.'
        )
      );
    }
  };

  const machineHeaderText = currentSheet.machineName
    ? currentSheet.machineId
      ? `${currentSheet.machineName} (${currentSheet.machineId})`
      : currentSheet.machineName
    : CHECKSHEET_META.machineType;

  return (
    <div className="space-y-4">
      {/* Compact Action Controls (Non-print) */}
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/machines')}
            className="h-9 px-3 rounded-xl bg-white border border-[#d6deeb] hover:bg-[#f3f6fb] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          {currentSheet.machineId && (
            <span className="px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0c1bd6] text-xs font-extrabold">
              {currentSheet.machineId} — {currentSheet.machineName}
            </span>
          )}

          {activeFrequency && (
            <StatusBadge
              status={`${activeFrequency} Inspection`}
              variant={FREQUENCY_BADGE_VARIANTS[activeFrequency] || 'blue'}
              className="px-2.5 py-1 text-xs"
            />
          )}

          {persistedRecord && (
            <StatusBadge
              status={currentStatus}
              variant={CHECKSHEET_STATUS_VARIANTS[currentStatus] || 'slate'}
              showDot
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {perms.canViewHistory && (
            <button
              type="button"
              onClick={() =>
                navigate(
                  machineId
                    ? `/machines/inspection-history?machineId=${encodeURIComponent(machineId)}`
                    : '/machines/inspection-history'
                )
              }
              className="h-9 px-3.5 rounded-xl bg-white border border-[#d6deeb] hover:bg-[#f3f6fb] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>Inspection History</span>
            </button>
          )}

          {perms.canFillAndSubmit && persistedRecord && currentStatus !== 'Draft' && (
            <button
              type="button"
              onClick={() => setSearchParams({ id: machineId, new: '1' })}
              className="h-9 px-3.5 rounded-xl bg-white border border-[#d6deeb] hover:bg-[#f3f6fb] text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>New Checksheet</span>
            </button>
          )}

          {isTechnicianEditable && (
            <>
              <button
                type="button"
                onClick={handleResetSheet}
                className="h-9 px-3.5 rounded-xl bg-white border border-[#d6deeb] hover:bg-[#f3f6fb] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Sheet</span>
              </button>
              <button
                type="button"
                onClick={handleSaveDraft}
                className="h-9 px-3.5 rounded-xl bg-white border border-[#d6deeb] hover:bg-[#f3f6fb] text-[#334155] hover:text-[#0c1bd6] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Draft</span>
              </button>
              <button
                type="button"
                onClick={handleSubmitChecksheet}
                className="h-9 px-3.5 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit Checksheet</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-3.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-[0_4px_12px_rgba(12,27,214,0.22)] transition-all cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Checksheet</span>
          </button>
        </div>
      </div>

      {/* Scheduled Inspection Context Banner (Non-print) */}
      {activeScheduleMeta && (
        <div className="bg-[#eef4ff]/65 rounded-2xl border border-[#dce7ff] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs print:hidden">
          <div className="flex flex-wrap items-center gap-3 text-[#1e3a8a] font-semibold">
            <span>
              Frequency:{' '}
              <strong className="text-[#0c1bd6]">
                {activeFrequency || 'Unscheduled'}
              </strong>{' '}
              ({visibleChecksheetItems.length} checkpoints)
            </span>
            {activeScheduleMeta.scheduledDueDate && (
              <span>
                Scheduled Due Date:{' '}
                <strong className="text-[#0f172a]">
                  {activeScheduleMeta.scheduledDueDate}
                </strong>
              </span>
            )}
            {activeScheduleMeta.technicianName && (
              <span>
                Assigned Technician:{' '}
                <strong className="text-[#0f172a]">
                  {activeScheduleMeta.technicianName}
                </strong>
              </span>
            )}
          </div>
          {perms.canFillAndSubmit && !isAssignedToCurrentTechnician && (
            <span className="text-[11px] font-bold text-[#b91c1c]">
              Read-only: assigned to {activeScheduleMeta.technicianName}
            </span>
          )}
          {(currentSheet.reviewedBy || currentSheet.approvedBy) && (
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#475569] font-semibold mt-1 w-full">
              {currentSheet.reviewedBy && (
                <span>
                  Engineer Review: <strong className="text-[#0f172a]">{currentSheet.reviewedBy}</strong>
                  {currentSheet.reviewedAt ? ` (${currentSheet.reviewedAt})` : ''}
                </span>
              )}
              {currentSheet.approvedBy && (
                <span>
                  Admin Approval: <strong className="text-[#0f172a]">{currentSheet.approvedBy}</strong>
                  {currentSheet.approvedAt ? ` (${currentSheet.approvedAt})` : ''}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {(currentStatus === 'Rework Required' || isRejectedStatus) && (
        <div className="p-3.5 rounded-xl bg-[#feeceb] border border-[#fecaca] text-xs text-[#991b1b] space-y-1 print:hidden">
          <p className="font-extrabold">
            {currentStatus === 'Rejected by Admin'
              ? 'Checksheet Rejected by Admin'
              : currentStatus === 'Rejected by Engineer'
                ? `Checksheet Rejected by ${currentSheet.reviewedBy || 'Engineer'}`
                : 'Checksheet Rejected — Re-fill Required'}
          </p>
          <p className="font-medium">
            {currentSheet.rejectionReason ||
              (currentStatus === 'Rejected by Admin'
                ? currentSheet.adminRemarks ||
                  'Please review, re-fill the checksheet, and re-submit.'
                : currentSheet.engineerRemarks ||
                  'Please review, re-fill the checksheet, and re-submit.')}
          </p>
        </div>
      )}

      {/* Engineer / Admin Role-Specific Approval Bar (Non-print, shown only when actionable) */}
      {canPerformEngineerReview && (
        <div className="bg-white rounded-2xl border border-[#edf1f7] px-4 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center gap-3 text-xs print:hidden">
          <span className="font-bold text-[#334155] shrink-0">
            Engineer Review ({currentSheet.recordId}):
          </span>
          <input
            type="text"
            value={engineerRemarksInput}
            onChange={(e) => setRoleRemark('engineerRemarks', e.target.value)}
            placeholder="Optional Engineer review / rejection remarks..."
            className="flex-1 h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-medium text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
          />
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <button
              type="button"
              onClick={handleEngineerReject}
              className="h-9 px-3.5 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Reject Checksheet</span>
            </button>
            <button
              type="button"
              onClick={handleEngineerApprove}
              className="h-9 px-4 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Submit to Admin</span>
            </button>
          </div>
        </div>
      )}

      {canPerformAdminApproval && (
        <div className="bg-white rounded-2xl border border-[#edf1f7] px-4 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.03)] flex flex-col sm:flex-row sm:items-center gap-3 text-xs print:hidden">
          <span className="font-bold text-[#334155] shrink-0">
            Admin Final Approval ({currentSheet.recordId}):
          </span>
          <input
            type="text"
            value={adminRemarksInput}
            onChange={(e) => setRoleRemark('adminRemarks', e.target.value)}
            placeholder="Optional final approval / rejection remarks..."
            className="flex-1 h-9 px-3 bg-[#f8fafc] border border-[#d6deeb] rounded-xl font-medium text-[#0f172a] focus:outline-none focus:border-[#0c1bd6]"
          />
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
            <button
              type="button"
              onClick={handleAdminReject}
              className="h-9 px-3.5 rounded-xl bg-[#dc2626] hover:bg-[#b91c1c] text-white font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Reject Checksheet</span>
            </button>
            <button
              type="button"
              onClick={handleAdminApproveClose}
              className="h-9 px-4 rounded-xl bg-[#16a34a] hover:bg-[#15803d] text-white font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Approve &amp; Close</span>
            </button>
          </div>
        </div>
      )}

      {validationError && (
        <div className="p-3.5 rounded-xl bg-[#feeceb] border border-[#fca5a5] text-[#b91c1c] text-xs font-bold flex items-center gap-2 print:hidden">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      {/* Exact Original Printable Check Sheet Document */}
      <section className="bg-white rounded-2xl border border-[#e8eef5] shadow-[0_1px_3px_rgba(15,23,42,0.03)] p-4 sm:p-5 overflow-x-auto">
        <div className="min-w-[1180px] text-[#000000] select-none">
          {/* Top Document Banner Table */}
          <table className="w-full border-collapse border border-[#1e293b] text-xs">
            <tbody>
              <tr>
                <td
                  rowSpan={3}
                  className="w-16 border border-[#1e293b] p-1.5 text-center align-middle bg-white"
                >
                  <img
                    src={loginLogo}
                    alt="Sanko Gosei"
                    className="w-10 h-10 object-contain mx-auto mix-blend-multiply"
                  />
                </td>
                <td
                  rowSpan={3}
                  className="border border-[#1e293b] px-4 py-2 text-center align-middle"
                >
                  <h2 className="text-xl font-extrabold tracking-wide text-[#000000]">
                    {getChecksheetTitleForFrequency(activeFrequency)}
                  </h2>
                </td>
                <td className="w-64 border border-[#1e293b] px-2.5 py-0.5 font-medium text-[11px]">
                  Doc. No.- {CHECKSHEET_META.docNo}
                </td>
              </tr>
              <tr>
                <td className="border border-[#1e293b] px-2.5 py-0.5 font-medium text-[11px]">
                  Rev No.- {CHECKSHEET_META.revNo}
                </td>
              </tr>
              <tr>
                <td className="border border-[#1e293b] px-2.5 py-0.5 font-medium text-[11px]">
                  Rev. Date -{CHECKSHEET_META.revDate}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Machine Name & Month Row */}
          <table className="w-full border-collapse border-x border-b border-[#1e293b] text-[11.5px]">
            <tbody>
              <tr>
                <td className="w-1/2 border-r border-[#1e293b] px-2.5 py-1 font-medium">
                  Machine name : {machineHeaderText}
                </td>
                <td className="w-1/2 px-2.5 py-1 font-medium">
                  Month:-
                </td>
              </tr>
            </tbody>
          </table>

          {/* Table 1: Inspection Standards (S.No. 1 - 27) */}
          <table className="w-full border-collapse border-x border-b border-[#1e293b] text-[11px]">
            <thead>
              <tr className="bg-white font-bold text-center text-[#000000]">
                <th className="w-12 border border-[#1e293b] px-1.5 py-1.5">
                  S.No.
                </th>
                <th className="w-[26%] border border-[#1e293b] px-2 py-1.5">
                  Check points (what)
                </th>
                <th className="w-[27%] border border-[#1e293b] px-2 py-1.5">
                  Where to check/Specification
                </th>
                <th className="w-[21%] border border-[#1e293b] px-2 py-1.5">
                  How to check
                </th>
                <th className="w-[22%] border border-[#1e293b] px-2 py-1.5">
                  Reaction plan
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleChecksheetItems.length === 0 ? (
                <tr className="bg-white">
                  <td
                    colSpan={5}
                    className="border border-[#1e293b] px-4 py-6 text-center text-[#64748b] font-semibold"
                  >
                    No checklist points are configured for &ldquo;{activeFrequency}&rdquo; inspection frequency.
                  </td>
                </tr>
              ) : (
                visibleChecksheetItems.map((item) => (
                  <tr
                    key={item.sNo}
                    className={item.highlightRow ? 'bg-[#ffff00]' : 'bg-white'}
                  >
                    <td className="border border-[#1e293b] px-1.5 py-1 text-center font-medium">
                      {item.sNo}
                    </td>
                    <td className="border border-[#1e293b] px-2 py-1 leading-snug">
                      {item.checkpoint}
                    </td>
                    <td className="border border-[#1e293b] px-2 py-1 leading-snug">
                      {item.specification}
                    </td>
                    <td className="border border-[#1e293b] px-2 py-1 leading-snug">
                      {item.howToCheck}
                    </td>
                    <td className="border border-[#1e293b] px-2 py-1 leading-snug">
                      {item.reactionPlan}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {/* Table 2: Daily / Weekly / Monthly Check Grid (Days 1 - 31) */}
          <table className="w-full table-fixed border-collapse border-x border-b border-[#1e293b] text-[10.5px]">
            <colgroup>
              <col className="w-9" />
              <col className="w-60" />
              <col className="w-8" />
              {CHECKSHEET_DAYS.map((day) => (
                <col key={day} className="w-7" />
              ))}
            </colgroup>
            <thead>
              <tr className="bg-white text-center font-bold text-[#000000]">
                <th className="border border-[#1e293b] px-1 py-1" />
                <th className="border border-[#1e293b] px-2 py-1">
                  Check points (what)
                </th>
                <th className="border border-[#1e293b] px-1 py-1">F</th>
                {CHECKSHEET_DAYS.map((day) => (
                  <th
                    key={day}
                    className="border border-[#1e293b] px-0.5 py-1 tabular-nums"
                  >
                    {day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleTrackingGroups.length === 0 ? (
                <tr className="bg-white">
                  <td
                    colSpan={34}
                    className="border border-[#1e293b] px-4 py-6 text-center text-[#64748b] font-semibold"
                  >
                    No checklist points are configured for &ldquo;{activeFrequency}&rdquo; inspection frequency.
                  </td>
                </tr>
              ) : (
                visibleTrackingGroups.map((group) =>
                  group.rows.map((item, idx) => {
                    const isLastInGroup = idx === group.rows.length - 1;
                    return (
                      <tr
                        key={item.sNo}
                        className={`bg-white hover:bg-[#f8fafc] ${isLastInGroup ? 'border-b-2 border-b-[#1e293b]' : ''
                          }`}
                      >
                        <td className="border border-[#1e293b] px-1 py-1.5 text-center font-medium">
                          {item.sNo}
                        </td>
                        <td className="border border-[#1e293b] px-2 py-1.5 leading-snug">
                          {item.checkpoint}
                        </td>
                        {idx === 0 && (
                          <td
                            rowSpan={group.rows.length}
                            className="border border-[#1e293b] border-b-2 border-b-[#1e293b] px-0.5 py-1 text-center align-middle font-medium bg-white"
                          >
                            <span
                              className="inline-block [writing-mode:vertical-rl] rotate-180 tracking-wide"
                            >
                              {group.frequency}
                            </span>
                          </td>
                        )}
                        {CHECKSHEET_DAYS.map((day) => {
                          const mark = currentSheet.marks[`${item.sNo}-${day}`] || '';
                          return (
                            <td
                              key={day}
                              onClick={() => handleToggleCell(item.sNo, day)}
                              className={`border border-[#1e293b] text-center align-middle transition-colors ${isTechnicianEditable ? 'cursor-pointer' : ''
                                } ${mark === 'OK'
                                  ? 'bg-[#f0fdf4]'
                                  : mark === 'NG'
                                    ? 'bg-[#fef2f2]'
                                    : mark === 'NA'
                                      ? 'bg-[#f8fafc]'
                                      : isTechnicianEditable
                                        ? 'hover:bg-[#eef4ff]'
                                        : ''
                                }`}
                            >
                              {renderMarkSymbol(mark)}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })
                )
              )}

              {/* Performed by (initial)- Row (Grey Shaded) */}
              <tr className="bg-[#bfbfbf]">
                <td className="border border-[#1e293b] px-1 py-2" />
                <td
                  colSpan={2}
                  className="border border-[#1e293b] px-2 py-2 font-medium text-[11px]"
                >
                  Performed by (initial)-
                </td>
                {CHECKSHEET_DAYS.map((day) => (
                  <td
                    key={day}
                    className="border border-[#1e293b] p-0 text-center align-middle"
                  >
                    <input
                      type="text"
                      readOnly={!isTechnicianEditable}
                      value={currentSheet.performedBy[day] || ''}
                      onChange={(e) =>
                        handleInitialChange('performedBy', day, e.target.value)
                      }
                      aria-label={`Performed by day ${day}`}
                      className="w-full h-7 bg-transparent text-center text-[10px] font-semibold focus:outline-none focus:bg-white/60"
                    />
                  </td>
                ))}
              </tr>

              {/* Verified by (initial)- Row */}
              <tr className="bg-white">
                <td className="border border-[#1e293b] px-1 py-2" />
                <td
                  colSpan={2}
                  className="border border-[#1e293b] px-2 py-2 font-medium text-[11px]"
                >
                  Verified by (initial)-
                </td>
                {CHECKSHEET_DAYS.map((day) => (
                  <td
                    key={day}
                    className="border border-[#1e293b] p-0 text-center align-middle"
                  >
                    <input
                      type="text"
                      readOnly={!isTechnicianEditable}
                      value={currentSheet.verifiedBy[day] || ''}
                      onChange={(e) =>
                        handleInitialChange('verifiedBy', day, e.target.value)
                      }
                      aria-label={`Verified by day ${day}`}
                      className="w-full h-7 bg-transparent text-center text-[10px] font-semibold focus:outline-none focus:bg-[#f8fafc]"
                    />
                  </td>
                ))}
              </tr>

              {/* Symbol Legend Row */}
              <tr className="bg-white text-[11px]">
                <td colSpan={34} className="border border-[#1e293b] px-6 py-1.5">
                  <div className="grid grid-cols-3 items-center max-w-4xl">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center justify-center w-4 h-4 border border-[#1e293b] text-[11px] font-bold">
                        ✓
                      </span>
                      <span>Checked- OK</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-[#1e293b] text-[10px] font-bold">
                        ✕
                      </span>
                      <span>Checked- not OK</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-block w-4 h-2.5 border border-[#1e293b]" />
                      <span>Not checked</span>
                    </div>
                  </div>
                </td>
              </tr>

              {/* Narrow Blank Grid Spacer Row */}
              <tr className="bg-white h-4">
                <td className="border border-[#1e293b]" />
                <td colSpan={2} className="border border-[#1e293b]" />
                {CHECKSHEET_DAYS.map((day) => (
                  <td key={day} className="border border-[#1e293b]" />
                ))}
              </tr>
            </tbody>
          </table>

          {/* Table 3: Observation & Actions Log (1-10 Left, 11-20 Right) */}
          <table className="w-full table-fixed border-collapse border-x border-b border-[#1e293b] text-[11px]">
            <colgroup>
              <col className="w-9" />
              <col className="w-28" />
              <col className="w-8" />
              <col className="w-16" />
              <col />
              <col className="w-8" />
              <col className="w-9" />
              <col className="w-28" />
              <col className="w-16" />
              <col />
            </colgroup>
            <thead>
              <tr className="bg-white text-center font-medium">
                <th className="border border-[#1e293b] py-1">#</th>
                <th className="border border-[#1e293b] py-1">Date</th>
                <th className="border border-[#1e293b] py-1" />
                <th className="border border-[#1e293b] py-1">CP No</th>
                <th className="border border-[#1e293b] py-1">Observation &amp; actions</th>
                <th className="border border-[#1e293b] py-1" />
                <th className="border border-[#1e293b] py-1">#</th>
                <th className="border border-[#1e293b] py-1">Date</th>
                <th className="border border-[#1e293b] py-1">CP No</th>
                <th className="border border-[#1e293b] py-1">Observation &amp; actions</th>
              </tr>
            </thead>
            <tbody>
              {OBSERVATION_ROW_NUMBERS.map((leftNum) => {
                const rightNum = leftNum + 10;
                return (
                  <tr key={leftNum} className="bg-white">
                    <td className="border border-[#1e293b] px-1 py-1 text-center font-medium">
                      {leftNum}
                    </td>
                    <td className="border border-[#1e293b] p-0">
                      <input
                        type="text"
                        readOnly={!isTechnicianEditable}
                        value={currentSheet.observations[`${leftNum}-date`] || ''}
                        onChange={(e) =>
                          handleObservationChange(leftNum, 'date', e.target.value)
                        }
                        aria-label={`Row ${leftNum} Date`}
                        className="w-full h-6 px-1.5 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                      />
                    </td>
                    <td className="border border-[#1e293b] p-0" />
                    <td className="border border-[#1e293b] p-0">
                      <input
                        type="text"
                        readOnly={!isTechnicianEditable}
                        value={currentSheet.observations[`${leftNum}-cpNo`] || ''}
                        onChange={(e) =>
                          handleObservationChange(leftNum, 'cpNo', e.target.value)
                        }
                        aria-label={`Row ${leftNum} CP No`}
                        className="w-full h-6 px-1.5 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                      />
                    </td>
                    <td className="border border-[#1e293b] p-0">
                      <input
                        type="text"
                        readOnly={!isTechnicianEditable}
                        value={currentSheet.observations[`${leftNum}-obs`] || ''}
                        onChange={(e) =>
                          handleObservationChange(leftNum, 'obs', e.target.value)
                        }
                        aria-label={`Row ${leftNum} Observation & actions`}
                        className="w-full h-6 px-2 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                      />
                    </td>

                    <td className="border border-[#1e293b] p-0" />

                    <td className="border border-[#1e293b] px-1 py-1 text-center font-medium">
                      {rightNum}
                    </td>
                    <td className="border border-[#1e293b] p-0">
                      <input
                        type="text"
                        readOnly={!isTechnicianEditable}
                        value={currentSheet.observations[`${rightNum}-date`] || ''}
                        onChange={(e) =>
                          handleObservationChange(rightNum, 'date', e.target.value)
                        }
                        aria-label={`Row ${rightNum} Date`}
                        className="w-full h-6 px-1.5 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                      />
                    </td>
                    <td className="border border-[#1e293b] p-0">
                      <input
                        type="text"
                        readOnly={!isTechnicianEditable}
                        value={currentSheet.observations[`${rightNum}-cpNo`] || ''}
                        onChange={(e) =>
                          handleObservationChange(rightNum, 'cpNo', e.target.value)
                        }
                        aria-label={`Row ${rightNum} CP No`}
                        className="w-full h-6 px-1.5 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                      />
                    </td>
                    <td className="border border-[#1e293b] p-0">
                      <input
                        type="text"
                        readOnly={!isTechnicianEditable}
                        value={currentSheet.observations[`${rightNum}-obs`] || ''}
                        onChange={(e) =>
                          handleObservationChange(rightNum, 'obs', e.target.value)
                        }
                        aria-label={`Row ${rightNum} Observation & actions`}
                        className="w-full h-6 px-2 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Bottom Footer Grid: Revision History + PREPARED BY- + APPROVED BY- */}
          <table className="w-full table-fixed border-collapse text-[11px]">
            <colgroup>
              <col className="w-11" />
              <col className="w-60" />
              <col className="w-10" />
              <col className="w-10" />
              <col className="w-8" />
              <col className="w-8" />
              <col className="w-8" />
              {Array.from({ length: 18 }, (_, i) => (
                <col key={i} />
              ))}
            </colgroup>
            <tbody>
              {/* Row 1: Revision History | PREPARED BY- | APPROVED BY- */}
              <tr className="bg-white">
                <td
                  colSpan={7}
                  className="border border-[#1e293b] py-1 text-center text-sm font-medium"
                >
                  Revision History
                </td>
                <td
                  colSpan={9}
                  className="border border-[#1e293b] px-2 py-1 align-middle font-medium text-xs"
                >
                  PREPARED BY-
                </td>
                <td
                  colSpan={9}
                  className="border border-[#1e293b] px-2 py-1 align-middle font-medium text-xs"
                >
                  APPROVED BY-
                </td>
              </tr>

              {/* Row 2: S.No. | Description | Revision No | Revision Date + bordered grid on right */}
              <tr className="bg-white text-center font-medium">
                <td className="border border-[#1e293b] px-1 py-0.5">S.No.</td>
                <td className="border border-[#1e293b] px-2 py-0.5">Description</td>
                <td colSpan={2} className="border border-[#1e293b] px-1 py-0.5">
                  Revision No
                </td>
                <td colSpan={3} className="border border-[#1e293b] px-1 py-0.5">
                  Revision Date
                </td>
                {Array.from({ length: 18 }, (_, i) => (
                  <td
                    key={i}
                    className={`border border-[#e2e8f0] ${i === 0 ? 'border-l-[#1e293b]' : ''
                      } ${i === 17 ? 'border-r-[#1e293b]' : ''}`}
                  />
                ))}
              </tr>

              {/* Rows 3-6: Editable Revision entries */}
              {currentSheet.revisions.slice(0, 4).map((rev, idx) => (
                <tr key={idx} className="h-5 bg-white">
                  <td className="border border-[#1e293b] p-0">
                    <input
                      type="text"
                      readOnly={!isTechnicianEditable}
                      value={rev.sNo}
                      onChange={(e) =>
                        handleRevisionChange(idx, 'sNo', e.target.value)
                      }
                      aria-label={`Revision row ${idx + 1} S.No.`}
                      className="w-full h-5 px-1 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                    />
                  </td>
                  <td className="border border-[#1e293b] p-0">
                    <input
                      type="text"
                      readOnly={!isTechnicianEditable}
                      value={rev.description}
                      onChange={(e) =>
                        handleRevisionChange(idx, 'description', e.target.value)
                      }
                      aria-label={`Revision row ${idx + 1} Description`}
                      className="w-full h-5 px-2 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                    />
                  </td>
                  <td colSpan={2} className="border border-[#1e293b] p-0">
                    <input
                      type="text"
                      readOnly={!isTechnicianEditable}
                      value={rev.revisionNo}
                      onChange={(e) =>
                        handleRevisionChange(idx, 'revisionNo', e.target.value)
                      }
                      aria-label={`Revision row ${idx + 1} Revision No`}
                      className="w-full h-5 px-1 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                    />
                  </td>
                  <td colSpan={3} className="border border-[#1e293b] p-0">
                    <input
                      type="text"
                      readOnly={!isTechnicianEditable}
                      value={rev.revisionDate}
                      onChange={(e) =>
                        handleRevisionChange(idx, 'revisionDate', e.target.value)
                      }
                      aria-label={`Revision row ${idx + 1} Revision Date`}
                      className="w-full h-5 px-1 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                    />
                  </td>
                  {Array.from({ length: 18 }, (_, i) => (
                    <td
                      key={i}
                      className={`border border-[#e2e8f0] ${i === 0 ? 'border-l-[#1e293b]' : ''
                        } ${i === 17 ? 'border-r-[#1e293b]' : ''}`}
                    />
                  ))}
                </tr>
              ))}

              {/* Row 7: Bottom divided row matching screenshot */}
              <tr className="h-5 bg-white">
                <td className="border border-[#1e293b]" />
                <td className="border border-[#1e293b]" />
                <td className="border border-[#1e293b]" />
                <td className="border border-[#1e293b]" />
                <td className="border border-[#1e293b]" />
                <td className="border border-[#1e293b]" />
                <td className="border border-[#1e293b]" />
                {Array.from({ length: 18 }, (_, i) => (
                  <td
                    key={i}
                    className={`border border-[#e2e8f0] ${i === 0 ? 'border-l-[#1e293b]' : ''
                      } ${i === 17 ? 'border-r-[#1e293b]' : ''}`}
                  />
                ))}
              </tr>

              {/* Row 8: Final 4-column editable blank row with bottom/right outer box border */}
              <tr className="h-5 bg-white">
                <td className="border border-[#1e293b] p-0">
                  <input
                    type="text"
                    readOnly={!isTechnicianEditable}
                    value={currentSheet.revisions[4]?.sNo || ''}
                    onChange={(e) =>
                      handleRevisionChange(4, 'sNo', e.target.value)
                    }
                    aria-label="Revision row 5 S.No."
                    className="w-full h-5 px-1 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                  />
                </td>
                <td className="border border-[#1e293b] p-0">
                  <input
                    type="text"
                    readOnly={!isTechnicianEditable}
                    value={currentSheet.revisions[4]?.description || ''}
                    onChange={(e) =>
                      handleRevisionChange(4, 'description', e.target.value)
                    }
                    aria-label="Revision row 5 Description"
                    className="w-full h-5 px-2 bg-transparent text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                  />
                </td>
                <td colSpan={2} className="border border-[#1e293b] p-0">
                  <input
                    type="text"
                    readOnly={!isTechnicianEditable}
                    value={currentSheet.revisions[4]?.revisionNo || ''}
                    onChange={(e) =>
                      handleRevisionChange(4, 'revisionNo', e.target.value)
                    }
                    aria-label="Revision row 5 Revision No"
                    className="w-full h-5 px-1 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                  />
                </td>
                <td colSpan={3} className="border border-[#1e293b] p-0">
                  <input
                    type="text"
                    readOnly={!isTechnicianEditable}
                    value={currentSheet.revisions[4]?.revisionDate || ''}
                    onChange={(e) =>
                      handleRevisionChange(4, 'revisionDate', e.target.value)
                    }
                    aria-label="Revision row 5 Revision Date"
                    className="w-full h-5 px-1 bg-transparent text-center text-[10.5px] focus:outline-none focus:bg-[#f8fafc]"
                  />
                </td>
                {Array.from({ length: 18 }, (_, i) => (
                  <td
                    key={i}
                    className={`border border-[#e2e8f0] border-b-[#1e293b] ${i === 0 ? 'border-l-[#1e293b]' : ''
                      } ${i === 17 ? 'border-r-[#1e293b]' : ''}`}
                  />
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default DailyChecksheet;
