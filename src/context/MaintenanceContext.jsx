import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import {
  pmApiService,
  buildPmFillPayloadFromSheet,
  encodeTextWithPmRevisions,
  serializePmRevisionDetails,
  extractPmApiError,
} from '../features/maintenance/pm/pmApiService';

const MaintenanceContext = createContext(null);

const toCalendarTasks = (checklists) =>
  checklists.map((c) => {
    const isHrtcItemsOnly =
      !c.sub_machine_name &&
      Array.isArray(c.items) &&
      c.items.length > 0 &&
      c.items.every(
        (it) => String(it?.area || '').trim().toUpperCase() === 'HRTC'
      );
    return {
      pm_id: c.pm_id,
      pmId: c.pmId,
      createdAt: c.createdAt || 0,
      machineId: c.machineId,
      machineName: c.machineName,
      mainMachine: c.main_machine || c.line || '',
      line: c.line,
      subMachineId: c.sub_machine_id ?? (isHrtcItemsOnly ? 'virtual-hrtc' : null),
      subMachineName: c.sub_machine_name || (isHrtcItemsOnly ? 'HRTC' : ''),
      subCategory: c.sub_category || (isHrtcItemsOnly ? 'Hot Runner Temp Controller' : ''),
      frequency: c.frequency,
      scheduledDate: c.scheduledDate,
      startDate: c.startDate || c.scheduledDate || '',
      scheduledTime: c.scheduledTime || '10:00',
      stopDate: c.stopDate || c.endDate || '',
      endDate: c.endDate || c.stopDate || '',
      engineer: c.assignedEngineer,
      assignedEngineerId: c.assignedEngineerId || null,
      assignedTechnician: c.assignedTechnician,
      assignedTechnicianId: c.assignedTechnicianId || null,
      assignedTechnicianCode: c.assignedTechnicianCode || '',
      status: c.status,
      notes: c.finalRemarks || '',
    };
  });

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
        rawStatus: c.rawStatus || '',
        rejectedByRole: c.rejectedByRole || '',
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

  const [pmChecklists, setPmChecklists] = useState([]);
  const [isPmLoading, setIsPmLoading] = useState(false);
  const [pmError, setPmError] = useState('');

  // Scope loads per authenticated user/role so switching IDs aborts stale requests
  // and deduplicates concurrent in-flight PM list fetches (in-memory only, zero storage).
  const authSessionKey = isAuthenticated
    ? `${user?.id ?? user?.employeeCode ?? user?.email ?? 'auth'}|${normRole}`
    : '';
  const pmRequestSeqRef = useRef(0);
  const inFlightPmFetchRef = useRef({ key: '', promise: null });
  const activePmAbortRef = useRef(null);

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

      const dedupeKey = `${authSessionKey}|${JSON.stringify(params || {})}`;
      if (
        inFlightPmFetchRef.current.promise &&
        inFlightPmFetchRef.current.key === dedupeKey
      ) {
        return inFlightPmFetchRef.current.promise;
      }

      const reqSeq = ++pmRequestSeqRef.current;
      if (activePmAbortRef.current) {
        activePmAbortRef.current.abort();
      }
      const controller = new AbortController();
      activePmAbortRef.current = controller;

      setIsPmLoading(true);
      setPmError('');

      const fetchPromise = (async () => {
        try {
          const res = await pmApiService.fetchPmList(params, {
            signal: controller.signal,
          });
          if (reqSeq === pmRequestSeqRef.current && !controller.signal.aborted) {
            setPmChecklists(res.items);
          }
          return res.items;
        } catch (err) {
          if (err?.isAborted || err?.name === 'AbortError' || controller.signal.aborted) {
            return [];
          }
          if (reqSeq === pmRequestSeqRef.current) {
            const msg = extractPmApiError(
              err,
              'Unable to load PM schedules from server.'
            );
            setPmError(msg);
          }
          return [];
        } finally {
          if (inFlightPmFetchRef.current.key === dedupeKey) {
            inFlightPmFetchRef.current = { key: '', promise: null };
          }
          if (reqSeq === pmRequestSeqRef.current) {
            setIsPmLoading(false);
          }
        }
      })();

      inFlightPmFetchRef.current = { key: dedupeKey, promise: fetchPromise };
      return fetchPromise;
    },
    [canAccessPm, authSessionKey]
  );

  useEffect(() => {
    const syncSession = async () => {
      if (!canAccessPm || !authSessionKey) {
        if (activePmAbortRef.current) {
          activePmAbortRef.current.abort();
          activePmAbortRef.current = null;
        }
        inFlightPmFetchRef.current = { key: '', promise: null };
        pmRequestSeqRef.current += 1;
        setPmChecklists([]);
        setPmError('');
        setIsPmLoading(false);
        return;
      }

      // Clear previous user's in-memory list immediately on user/role switch
      setPmChecklists([]);
      setPmError('');
      inFlightPmFetchRef.current = { key: '', promise: null };

      await refreshPmChecklists();
    };

    syncSession();

    return () => {
      if (activePmAbortRef.current) {
        activePmAbortRef.current.abort();
        activePmAbortRef.current = null;
      }
      inFlightPmFetchRef.current = { key: '', promise: null };
    };
  }, [canAccessPm, authSessionKey, refreshPmChecklists]);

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
      const record = await pmApiService.fetchPmById(pmIdentifier);
      if (record) upsertLocalPm(record);
      return record;
    },
    [upsertLocalPm]
  );

  // POST /api/pm
  const addPmTask = useCallback(
    async (newTask) => {
      try {
        const startDate = String(
          newTask.startDate || newTask.scheduledDate || ''
        ).trim();
        const endDate = String(
          newTask.stopDate || newTask.endDate || ''
        ).trim();
        const payload = {
          machine_id: Number(newTask.machineId) || newTask.machineId,
          ...(newTask.subMachineId
            ? { sub_machine_id: Number(newTask.subMachineId) || newTask.subMachineId }
            : {}),
          model: newTask.model || null,
          date_of_insp: startDate,
          start_date: startDate,
          ...(endDate ? { end_date: endDate } : {}),
          start_time: newTask.scheduledTime || '10:00',
          frequency: newTask.frequency || 'Quarterly',
          assigned_technician_id:
            newTask.assignedTechnicianId ?? newTask.assigned_to ?? null,
          assigned_engineer_id: newTask.engineerId ?? null,
          other_abnormalities: newTask.notes || null,
          ...(Array.isArray(newTask.items) && newTask.items.length > 0
            ? { items: newTask.items }
            : {}),
        };
        const res = await pmApiService.createPm(payload);
        if (res.pm) upsertLocalPm(res.pm);
        // Sync full list in background so Add PM closes immediately after POST 201
        refreshPmChecklists().catch(() => {});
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
      try {
        const startDate = String(
          updates.startDate || updates.scheduledDate || ''
        ).trim();
        const endDate = String(
          updates.stopDate || updates.endDate || ''
        ).trim();
        const payload = {
          ...(startDate ? { date_of_insp: startDate, start_date: startDate } : {}),
          ...(endDate ? { end_date: endDate } : {}),
          start_time: updates.scheduledTime,
          frequency: updates.frequency,
          assigned_technician_id:
            updates.assignedTechnicianId ?? updates.assigned_to ?? null,
        };
        const res = await pmApiService.updatePmSchedule(pmId, payload);
        if (res.pm) upsertLocalPm(res.pm);
        refreshPmChecklists().catch(() => {});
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

  // PATCH / PUT /api/pm/{pm_identifier}/fill (Save Draft)
  const savePmDraft = useCallback(
    async (pmId, sheet, remarks = '') => {
      try {
        const payload = buildPmFillPayloadFromSheet(sheet, remarks);
        const res = await pmApiService.fillPmChecksheet(pmId, payload);
        if (res.pm) upsertLocalPm(res.pm);
        const updated =
          res.pm || (await pmApiService.fetchPmById(pmId).catch(() => null));
        if (updated) upsertLocalPm(updated);
        refreshPmChecklists().catch(() => {});
        return { ok: true, checklist: updated, message: res.message };
      } catch (err) {
        return {
          ok: false,
          error: extractPmApiError(err, 'Unable to save PM checksheet draft.'),
        };
      }
    },
    [upsertLocalPm, refreshPmChecklists]
  );

  // PATCH / PUT / POST /api/pm/{pm_identifier}/submit (Technician submits for Engineer Review)
  const submitPmChecklist = useCallback(
    async (pmId, submittedBy, submissionOverride = null) => {
      const target = pmChecklists.find((c) => c.pmId === pmId);
      const sheet = submissionOverride?.pmSheetData || target?.pmSheetData || {};
      const remarks =
        submissionOverride?.finalRemarks ?? target?.finalRemarks ?? '';
      const payload = buildPmFillPayloadFromSheet(
        {
          ...sheet,
          checkedBy: sheet.checkedBy || submittedBy || undefined,
        },
        remarks
      );

      const res = await pmApiService.submitPmChecksheet(pmId, payload);
      const updated =
        res.pm || (await pmApiService.fetchPmById(pmId).catch(() => null));
      if (updated) upsertLocalPm(updated);
      refreshPmChecklists().catch(() => {});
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

  // PATCH / PUT / POST /api/pm/{pm_identifier}/review (Engineer reviews & forwards to Admin)
  const engineerReviewPmChecklist = useCallback(
    async (
      pmId,
      _decision,
      engineerRemarks = '',
      reviewedBy = '',
      model = '',
      revisionDetails = []
    ) => {
      try {
        const serializedRevs = serializePmRevisionDetails(revisionDetails);
        const encodedRemarks = encodeTextWithPmRevisions(
          engineerRemarks,
          revisionDetails
        );
        const reviewPayload = {
          verified_by: reviewedBy || null,
          inspected_by: reviewedBy || null,
          engineer_remarks: encodedRemarks,
          ...(serializedRevs.length > 0
            ? {
              revision_details: serializedRevs,
              revision_history: serializedRevs,
            }
            : {}),
        };
        if (String(model || '').trim()) {
          reviewPayload.model = String(model).trim();
        }
        const res = await pmApiService.reviewPmChecksheet(pmId, reviewPayload);
        const updated =
          res.pm || (await pmApiService.fetchPmById(pmId).catch(() => null));
        if (updated) upsertLocalPm(updated);
        refreshPmChecklists().catch(() => {});
        return {
          ok: true,
          status: updated?.status || 'Pending Admin Approval',
          checklist: updated,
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

  // PATCH / PUT / POST /api/pm/{pm_identifier}/close (with /approve fallback) — Admin final approval & closure
  const adminApproveClosePmChecklist = useCallback(
    async (pmId, adminRemarks = '', closedBy = '', revisionDetails = []) => {
      const baseRemarks =
        String(adminRemarks || '').trim() ||
        'Approved and formally closed by Admin.';
      const serializedRevs = serializePmRevisionDetails(revisionDetails);
      const encodedAdminRemarks = encodeTextWithPmRevisions(
        baseRemarks,
        revisionDetails
      );
      const payload = {
        verified_by: closedBy || null,
        admin_remarks: encodedAdminRemarks || baseRemarks,
        ...(serializedRevs.length > 0
          ? {
            revision_details: serializedRevs,
            revision_history: serializedRevs,
          }
          : {}),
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
        const updated =
          res.pm || (await pmApiService.fetchPmById(pmId).catch(() => null));
        if (updated) upsertLocalPm(updated);
        // Background sync picks up the auto-generated next cycle without blocking Approve
        refreshPmChecklists().catch(() => {});
        return { ok: true, checklist: updated, message: res.message };
      } catch (err) {
        return {
          ok: false,
          error: extractPmApiError(err, 'Unable to approve and close PM checksheet.'),
        };
      }
    },
    [upsertLocalPm, refreshPmChecklists]
  );

  // PATCH / PUT / POST /api/pm/{pm_identifier}/reject (Engineer or Admin rejects PM checksheet)
  const rejectPmChecklist = useCallback(
    async (
      pmId,
      rejectedByRole = 'Engineer',
      remarks = '',
      rejectedByName = '',
      revisionDetails = []
    ) => {
      const isAdminReject =
        String(rejectedByRole || '').trim().toLowerCase() === 'admin';
      const trimmedRemarks =
        String(remarks || '').trim() ||
        (isAdminReject
          ? 'Rejected by Admin. Please re-fill and re-submit.'
          : 'Rejected by Engineer. Please re-fill and re-submit.');
      const serializedRevs = serializePmRevisionDetails(revisionDetails);
      const encodedRemarks = encodeTextWithPmRevisions(
        trimmedRemarks,
        revisionDetails
      );
      const payload = {
        rejection_reason: encodedRemarks || trimmedRemarks,
        remarks: encodedRemarks || trimmedRemarks,
        ...(isAdminReject
          ? {
            admin_remarks: encodedRemarks || trimmedRemarks,
            verified_by: rejectedByName || null,
          }
          : {
            engineer_remarks: encodedRemarks || trimmedRemarks,
            verified_by: rejectedByName || null,
          }),
        ...(serializedRevs.length > 0
          ? {
            revision_details: serializedRevs,
            revision_history: serializedRevs,
          }
          : {}),
      };
      try {
        const res = await pmApiService.rejectPmChecksheet(pmId, payload);
        const updated =
          res.pm || (await pmApiService.fetchPmById(pmId).catch(() => null));
        if (updated) upsertLocalPm(updated);
        refreshPmChecklists().catch(() => {});
        return {
          ok: true,
          status:
            updated?.status ||
            (isAdminReject ? 'Rejected by Admin' : 'Rejected by Engineer'),
          checklist: updated,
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
