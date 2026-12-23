import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import {
  pmApiService,
  buildPmFillPayloadFromSheet,
  extractPmApiError,
} from '../features/maintenance/pmApiService';
import {
  USE_TEMP_LOCAL_PM_STORAGE,
  loadTempPmItems,
  createTempPmRecord,
  updateTempPmRecord,
  deleteTempPmRecord,
  fillTempPmRecord,
  submitTempPmRecord,
  reviewTempPmRecord,
  closeTempPmRecord,
  rejectTempPmRecord,
} from '../features/maintenance/pmTempStorage';

const MaintenanceContext = createContext(null);

const toCalendarTasks = (checklists) =>
  checklists.map((c) => ({
    pm_id: c.pm_id,
    pmId: c.pmId,
    machineId: c.machineId,
    machineName: c.machineName,
    line: c.line,
    frequency: c.frequency,
    scheduledDate: c.scheduledDate,
    scheduledTime: c.scheduledTime || '10:00',
    engineer: c.assignedEngineer,
    assignedEngineerId: c.assignedEngineerId || null,
    assignedTechnician: c.assignedTechnician,
    assignedTechnicianId: c.assignedTechnicianId || null,
    assignedTechnicianCode: c.assignedTechnicianCode || '',
    status: c.status,
    notes: c.finalRemarks || '',
  }));

const toAdminFailureRecord = (checklist) => {
  const failedItems = (checklist.checklistItems || []).filter(
    (i) => i.result === 'Fail'
  );
  return {
    pmId: checklist.pmId,
    machineName: checklist.machineName,
    machineId: checklist.machineId,
    line: checklist.line,
    frequency: checklist.frequency,
    scheduledDate: checklist.scheduledDate,
    technicianName: checklist.assignedTechnician,
    engineerName: checklist.assignedEngineer,
    inspectionDate: checklist.inspectionDate,
    checklistItems: checklist.checklistItems || [],
    failedItems,
    technicianRemarks: checklist.finalRemarks,
    uploadedImages: checklist.supportingImages || [],
    submissionDate: checklist.submissionDate,
    status: checklist.status,
    adminRemarks: checklist.adminRemarks || '',
    closedBy: checklist.closedBy || '',
    closedAt: checklist.closedAt || '',
  };
};

const toPmHistory = (checklists) =>
  checklists
    .filter(
      (c) =>
        c.status === 'Submitted for Engineer Review' ||
        c.status === 'Rework Required' ||
        c.status === 'Rejected by Engineer' ||
        c.status === 'Rejected by Admin' ||
        c.status === 'Rejected' ||
        c.status === 'Pending Admin Approval' ||
        c.status === 'Completed' ||
        c.status === 'Failed / Pending Admin Review' ||
        c.status === 'Closed'
    )
    .map((c) => {
      const hasFail =
        c.hasFailures !== undefined
          ? Boolean(c.hasFailures)
          : (c.checklistItems || []).some((i) => i.result === 'Fail');
      return {
        pmId: c.pmId,
        machineId: c.machineId,
        machineName: c.machineName,
        line: c.line,
        pmType: c.frequency,
        assignedTechnician: c.assignedTechnician,
        submittedBy: c.submittedBy || c.assignedTechnician,
        assignedEngineer: c.assignedEngineer,
        scheduledDate: c.scheduledDate,
        inspectionDate: c.inspectionDate,
        submissionDate: c.submissionDate,
        checklistResult: hasFail ? 'Fail' : 'Pass',
        pmStatus: c.status,
        technicianRemarks: c.finalRemarks,
        reviewedBy: c.reviewedBy || '',
        reviewedAt: c.reviewedAt || '',
        engineerRemarks: c.engineerRemarks || '',
        adminRemarks: c.adminRemarks || '',
        closedBy: c.closedBy || '',
        closedAt: c.closedAt || '',
        uploadedImages: c.supportingImages || [],
        checklistItems: c.checklistItems || [],
      };
    });

export const MaintenanceProvider = ({ children }) => {
  const { isAuthenticated, activeRole, user, hasPermission } = useAuth();
  const normRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const canAccessPm =
    isAuthenticated &&
    normRole !== 'production engineer' &&
    (normRole === 'admin' ||
      normRole === 'engineer' ||
      normRole === 'technician' ||
      hasPermission('pm.view_calendar') ||
      hasPermission('pm.view_history'));

  const [pmChecklists, setPmChecklists] = useState(() =>
    USE_TEMP_LOCAL_PM_STORAGE ? loadTempPmItems() : []
  );
  const [isPmLoading, setIsPmLoading] = useState(false);
  const [pmError, setPmError] = useState('');

  const upsertLocalPm = useCallback((record) => {
    if (!record) return;
    setPmChecklists((prev) => {
      const exists = prev.some(
        (c) =>
          c.pmId === record.pmId ||
          (record.pm_id != null && c.pm_id === record.pm_id)
      );
      if (exists) {
        return prev.map((c) =>
          c.pmId === record.pmId ||
            (record.pm_id != null && c.pm_id === record.pm_id)
            ? record
            : c
        );
      }
      return [record, ...prev];
    });
  }, []);

  const refreshPmChecklists = useCallback(
    async (params = {}) => {
      if (!canAccessPm) {
        setPmChecklists([]);
        setPmError('');
        setIsPmLoading(false);
        return [];
      }
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const stored = loadTempPmItems();
        setPmChecklists(stored);
        setPmError('');
        setIsPmLoading(false);
        return stored;
      }
      setIsPmLoading(true);
      setPmError('');
      try {
        const res = await pmApiService.fetchPmList(params);
        setPmChecklists(res.items);
        return res.items;
      } catch (err) {
        const msg = extractPmApiError(
          err,
          'Unable to load PM schedules from server.'
        );
        setPmError(msg);
        return [];
      } finally {
        setIsPmLoading(false);
      }
    },
    [canAccessPm]
  );

  useEffect(() => {
    if (!canAccessPm || USE_TEMP_LOCAL_PM_STORAGE) return undefined;
    let active = true;
    const load = async () => {
      setIsPmLoading(true);
      setPmError('');
      try {
        const res = await pmApiService.fetchPmList();
        if (active) setPmChecklists(res.items);
      } catch (err) {
        if (active) {
          setPmError(
            extractPmApiError(err, 'Unable to load PM schedules from server.')
          );
        }
      } finally {
        if (active) setIsPmLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [canAccessPm]);

  const pmTasks = useMemo(
    () => (canAccessPm ? toCalendarTasks(pmChecklists) : []),
    [canAccessPm, pmChecklists]
  );
  const pmHistory = useMemo(
    () => (canAccessPm ? toPmHistory(pmChecklists) : []),
    [canAccessPm, pmChecklists]
  );
  const adminFailureQueue = useMemo(
    () =>
      canAccessPm
        ? pmChecklists
          .filter(
            (c) =>
              (c.hasFailures ||
                (c.checklistItems || []).some((i) => i.result === 'Fail')) &&
              (c.status === 'Pending Admin Approval' ||
                c.status === 'Failed / Pending Admin Review' ||
                c.status === 'Closed')
          )
          .map(toAdminFailureRecord)
        : [],
    [canAccessPm, pmChecklists]
  );

  // GET /api/pm/{pm_identifier}
  const fetchPmById = useCallback(
    async (pmIdentifier) => {
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const stored = loadTempPmItems();
        setPmChecklists(stored);
        return (
          stored.find(
            (c) =>
              c.pmId === pmIdentifier || String(c.pm_id) === String(pmIdentifier)
          ) || null
        );
      }
      const record = await pmApiService.fetchPmById(pmIdentifier);
      if (record) upsertLocalPm(record);
      return record;
    },
    [upsertLocalPm]
  );

  // POST /api/pm
  const addPmTask = useCallback(
    async (newTask) => {
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { record, pmItems } = createTempPmRecord(newTask);
        setPmChecklists(pmItems);
        return {
          ok: true,
          checklist: record,
          message: `${record.pmId} (${record.machineId} • ${record.frequency}) scheduled successfully.`,
        };
      }
      try {
        const payload = {
          machine_id: Number(newTask.machineId) || newTask.machineId,
          model: newTask.model || null,
          date_of_insp: newTask.scheduledDate,
          start_time: newTask.scheduledTime || '10:00',
          frequency: newTask.frequency || 'Quarterly',
          assigned_technician_id:
            newTask.assignedTechnicianId ?? newTask.assigned_to ?? null,
          assigned_engineer_id: newTask.engineerId ?? null,
          other_abnormalities: newTask.notes || null,
        };
        const res = await pmApiService.createPm(payload);
        if (res.pm) upsertLocalPm(res.pm);
        void refreshPmChecklists();
        return { ok: true, checklist: res.pm, message: res.message };
      } catch (err) {
        return {
          ok: false,
          error: extractPmApiError(err, 'Unable to create PM schedule.'),
        };
      }
    },
    [upsertLocalPm, refreshPmChecklists]
  );

  // PUT /api/pm/{pm_identifier}
  const updatePmTask = useCallback(
    async (pmId, updates) => {
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { record, pmItems } = updateTempPmRecord(pmId, updates);
        setPmChecklists(pmItems);
        return {
          ok: true,
          checklist: record,
          message: `${pmId} updated successfully.`,
        };
      }
      try {
        const payload = {
          date_of_insp: updates.scheduledDate,
          start_time: updates.scheduledTime,
          frequency: updates.frequency,
          assigned_technician_id:
            updates.assignedTechnicianId ?? updates.assigned_to ?? null,
        };
        const res = await pmApiService.updatePmSchedule(pmId, payload);
        if (res.pm) upsertLocalPm(res.pm);
        void refreshPmChecklists();
        return { ok: true, checklist: res.pm, message: res.message };
      } catch (err) {
        return {
          ok: false,
          error: extractPmApiError(err, 'Unable to update PM schedule.'),
        };
      }
    },
    [upsertLocalPm, refreshPmChecklists]
  );

  // DELETE /api/pm/{pm_identifier}
  const deletePmTask = useCallback(
    async (pmId) => {
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { pmItems } = deleteTempPmRecord(pmId);
        setPmChecklists(pmItems);
        return { ok: true, message: `${pmId} deleted successfully.` };
      }
      try {
        const res = await pmApiService.deletePmSchedule(pmId);
        setPmChecklists((prev) =>
          prev.filter(
            (c) => c.pmId !== pmId && String(c.pm_id) !== String(pmId)
          )
        );
        await refreshPmChecklists();
        return { ok: true, message: res.message };
      } catch (err) {
        return {
          ok: false,
          error: extractPmApiError(err, 'Unable to delete PM schedule.'),
        };
      }
    },
    [refreshPmChecklists]
  );

  // Local in-memory edit helper for responsive typing before PATCH /fill or /submit
  const updatePmChecklist = useCallback((pmId, updater) => {
    setPmChecklists((prev) =>
      prev.map((c) => (c.pmId === pmId ? updater(c) : c))
    );
  }, []);

  // PATCH /api/pm/{pm_identifier}/fill (Save Draft)
  const savePmDraft = useCallback(
    async (pmId, sheet, remarks = '') => {
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { record, pmItems } = fillTempPmRecord(pmId, sheet, remarks);
        setPmChecklists(pmItems);
        return {
          ok: true,
          checklist: record,
          message: 'PM checksheet draft saved.',
        };
      }
      try {
        const payload = buildPmFillPayloadFromSheet(sheet, remarks);
        const res = await pmApiService.fillPmChecksheet(pmId, payload);
        if (res.pm) upsertLocalPm(res.pm);
        await refreshPmChecklists();
        return { ok: true, checklist: res.pm, message: res.message };
      } catch (err) {
        return {
          ok: false,
          error: extractPmApiError(err, 'Unable to save PM checksheet draft.'),
        };
      }
    },
    [upsertLocalPm, refreshPmChecklists]
  );

  // PATCH /api/pm/{pm_identifier}/submit (Technician submits for Engineer Review)
  const submitPmChecklist = useCallback(
    async (pmId, submittedBy, submissionOverride = null) => {
      const target = pmChecklists.find((c) => c.pmId === pmId);
      const sheet = submissionOverride?.pmSheetData || target?.pmSheetData || {};
      const remarks =
        submissionOverride?.finalRemarks ?? target?.finalRemarks ?? '';
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { record, pmItems } = submitTempPmRecord(pmId, {
          sheet,
          remarks,
          submittedBy,
          checklistItems: submissionOverride?.checklistItems || [],
          hasFailures: Boolean(submissionOverride?.hasFailures),
        });
        setPmChecklists(pmItems);
        const failedCount = (record?.checklistItems || []).filter(
          (i) => i.result === 'Fail'
        ).length;
        return {
          ok: true,
          status: record?.status || 'Submitted for Engineer Review',
          hasFailures: Boolean(record?.hasFailures || failedCount > 0),
          failedCount,
          checklist: record,
          message: 'PM checksheet submitted for Engineer review.',
        };
      }
      const payload = buildPmFillPayloadFromSheet(
        {
          ...sheet,
          checkedBy: sheet.checkedBy || submittedBy || undefined,
        },
        remarks
      );

      const res = await pmApiService.submitPmChecksheet(pmId, payload);
      if (res.pm) upsertLocalPm(res.pm);
      await refreshPmChecklists();
      const updated = res.pm;
      const failedCount = (updated?.checklistItems || []).filter(
        (i) => i.result === 'Fail'
      ).length;
      return {
        ok: true,
        status: updated?.status || 'Submitted for Engineer Review',
        hasFailures: Boolean(updated?.hasFailures || failedCount > 0),
        failedCount,
        checklist: updated,
        message: res.message,
      };
    },
    [pmChecklists, upsertLocalPm, refreshPmChecklists]
  );

  // PATCH /api/pm/{pm_identifier}/review (Engineer reviews & forwards to Admin)
  const engineerReviewPmChecklist = useCallback(
    async (
      pmId,
      _decision,
      engineerRemarks = '',
      reviewedBy = '',
      model = ''
    ) => {
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { record, pmItems } = reviewTempPmRecord(pmId, {
          reviewedBy: reviewedBy || 'Engineer',
          engineerRemarks,
          model,
        });
        setPmChecklists(pmItems);
        return {
          ok: true,
          status: record?.status || 'Pending Admin Approval',
          checklist: record,
          message: 'PM checksheet reviewed and forwarded to Admin.',
        };
      }
      try {
        const reviewPayload = {
          verified_by: reviewedBy || null,
          inspected_by: reviewedBy || null,
          engineer_remarks: String(engineerRemarks || '').trim() || null,
        };
        if (String(model || '').trim()) {
          reviewPayload.model = String(model).trim();
        }
        const res = await pmApiService.reviewPmChecksheet(pmId, reviewPayload);
        if (res.pm) upsertLocalPm(res.pm);
        await refreshPmChecklists();
        return {
          ok: true,
          status: res.pm?.status || 'Pending Admin Approval',
          checklist: res.pm,
          message: res.message,
        };
      } catch (err) {
        return {
          ok: false,
          error: extractPmApiError(err, 'Unable to review PM checksheet.'),
        };
      }
    },
    [upsertLocalPm, refreshPmChecklists]
  );

  // PATCH /api/pm/{pm_identifier}/close (with /approve fallback) — Admin final approval & closure
  const adminApproveClosePmChecklist = useCallback(
    async (pmId, adminRemarks = '', closedBy = '') => {
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { record, pmItems } = closeTempPmRecord(pmId, {
          closedBy: closedBy || 'Admin',
          adminRemarks,
        });
        setPmChecklists(pmItems);
        return {
          ok: true,
          checklist: record,
          message: 'PM checksheet approved and closed.',
        };
      }
      const payload = {
        verified_by: closedBy || null,
        admin_remarks:
          String(adminRemarks || '').trim() ||
          'Approved and formally closed by Admin.',
      };
      try {
        let res;
        try {
          res = await pmApiService.closePmChecksheet(pmId, payload);
        } catch (closeErr) {
          if (closeErr?.statusCode === 404 || closeErr?.statusCode === 405) {
            res = await pmApiService.approvePmChecksheet(pmId, payload);
          } else {
            throw closeErr;
          }
        }
        if (res.pm) upsertLocalPm(res.pm);
        await refreshPmChecklists();
        return { ok: true, checklist: res.pm, message: res.message };
      } catch (err) {
        return {
          ok: false,
          error: extractPmApiError(err, 'Unable to approve and close PM checksheet.'),
        };
      }
    },
    [upsertLocalPm, refreshPmChecklists]
  );

  // PATCH /api/pm/{pm_identifier}/reject (Engineer or Admin rejects PM checksheet)
  const rejectPmChecklist = useCallback(
    async (pmId, rejectedByRole = 'Engineer', remarks = '', rejectedByName = '') => {
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { record, pmItems } = rejectTempPmRecord(pmId, {
          rejectedByRole,
          reason: remarks,
        });
        setPmChecklists(pmItems);
        return {
          ok: true,
          status: record?.status,
          checklist: record,
          message: `PM checksheet rejected by ${rejectedByRole}.`,
        };
      }
      const isAdminReject =
        String(rejectedByRole || '').trim().toLowerCase() === 'admin';
      const trimmedRemarks =
        String(remarks || '').trim() ||
        (isAdminReject
          ? 'Rejected by Admin. Please re-fill and re-submit.'
          : 'Rejected by Engineer. Please re-fill and re-submit.');
      const payload = {
        rejection_reason: trimmedRemarks,
        remarks: trimmedRemarks,
        ...(isAdminReject
          ? { admin_remarks: trimmedRemarks, verified_by: rejectedByName || null }
          : { engineer_remarks: trimmedRemarks, verified_by: rejectedByName || null }),
      };
      try {
        const res = await pmApiService.rejectPmChecksheet(pmId, payload);
        if (res.pm) upsertLocalPm(res.pm);
        await refreshPmChecklists();
        return {
          ok: true,
          status:
            res.pm?.status ||
            (isAdminReject ? 'Rejected by Admin' : 'Rejected by Engineer'),
          checklist: res.pm,
          message: res.message,
        };
      } catch (err) {
        return {
          ok: false,
          error: extractPmApiError(
            err,
            'Unable to reject PM checksheet (backend /api/pm/{id}/reject endpoint may not be implemented yet).'
          ),
        };
      }
    },
    [upsertLocalPm, refreshPmChecklists]
  );

  const closeFailedPmRecord = useCallback(
    (pmId, adminRemarks, closedBy = '') =>
      adminApproveClosePmChecklist(pmId, adminRemarks, closedBy),
    [adminApproveClosePmChecklist]
  );

  return (
    <MaintenanceContext.Provider
      value={{
        pmTasks,
        pmChecklists: canAccessPm ? pmChecklists : [],
        pmHistory,
        adminFailureQueue,
        isPmLoading,
        pmError: canAccessPm ? pmError : '',
        refreshPmChecklists,
        fetchPmById,
        addPmTask,
        updatePmTask,
        deletePmTask,
        updatePmChecklist,
        savePmDraft,
        submitPmChecklist,
        engineerReviewPmChecklist,
        adminApproveClosePmChecklist,
        rejectPmChecklist,
        closeFailedPmRecord,
      }}
    >
      {children}
    </MaintenanceContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useMaintenance = () => {
  const context = useContext(MaintenanceContext);
  if (!context) {
    throw new Error('useMaintenance must be used within a MaintenanceProvider');
  }
  return context;
};
