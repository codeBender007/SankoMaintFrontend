import {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useCallback,
} from 'react';
import { machineService } from '../features/machines/machineService';
import { useAuth } from './AuthContext';
import {
  inspectionApiService,
  buildInspectionFillPayload,
  encodeEngineerRemarksWithObservations,
  encodeAdminRemarksWithTables,
  serializeFlatObservationsToRows,
  serializeRevisionHistoryRows,
  getInitials,
  extractInspectionApiError,
} from '../features/machines/inspectionApiService';

const MachineContext = createContext(null);

export const MachineProvider = ({ children }) => {
  const { isAuthenticated, activeRole, user, hasPermission } = useAuth();
  const canViewMachines = hasPermission('machines.view_status');
  const normRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const canAccessInspections =
    isAuthenticated &&
    normRole !== 'production engineer' &&
    (normRole === 'admin' ||
      normRole === 'engineer' ||
      normRole === 'technician' ||
      hasPermission('inspections.view'));

  const [machines, setMachines] = useState([]);
  const [machineFilterOptions, setMachineFilterOptions] = useState({
    main_machines: [],
    categories: [],
    makes: [],
  });
  const [isMachinesLoading, setIsMachinesLoading] = useState(false);
  const [machinesError, setMachinesError] = useState('');

  // Live API-backed Inspection state (zero localStorage, zero mock JSON)
  const [inspections, setInspections] = useState([]);
  const [inspectionCheckpoints, setInspectionCheckpoints] = useState([]);
  const [isInspectionsLoading, setIsInspectionsLoading] = useState(false);
  const [inspectionsError, setInspectionsError] = useState('');

  const upsertLocalInspection = useCallback((record) => {
    if (!record) return;
    setInspections((prev) => {
      const exists = prev.some(
        (r) =>
          r.recordId === record.recordId ||
          (record.inspection_id != null &&
            r.inspection_id === record.inspection_id)
      );
      if (exists) {
        return prev.map((r) =>
          r.recordId === record.recordId ||
          (record.inspection_id != null &&
            r.inspection_id === record.inspection_id)
            ? record
            : r
        );
      }
      return [record, ...prev];
    });
  }, []);

  const refreshMachines = useCallback(
    async (params = {}) => {
      if (!isAuthenticated || !canViewMachines) {
        setMachines([]);
        setMachineFilterOptions({ main_machines: [], categories: [], makes: [] });
        setMachinesError('');
        return;
      }

      setIsMachinesLoading(true);
      setMachinesError('');
      try {
        const { machines: fetched, filters } = await machineService.fetchMachines({
          page_size: 500,
          ...params,
        });
        setMachines(fetched);
        if (filters) {
          setMachineFilterOptions(filters);
        }
      } catch (err) {
        setMachinesError(
          err?.message || 'Unable to load machine master records from backend.'
        );
      } finally {
        setIsMachinesLoading(false);
      }
    },
    [isAuthenticated, canViewMachines]
  );

  const refreshInspections = useCallback(
    async (params = {}) => {
      if (!canAccessInspections) {
        setInspections([]);
        setInspectionsError('');
        setIsInspectionsLoading(false);
        return [];
      }

      setIsInspectionsLoading(true);
      setInspectionsError('');
      try {
        const res = await inspectionApiService.fetchInspections(params);
        setInspections(res.items);
        return res.items;
      } catch (err) {
        const msg = extractInspectionApiError(
          err,
          'Unable to load machine inspections from server.'
        );
        setInspectionsError(msg);
        return [];
      } finally {
        setIsInspectionsLoading(false);
      }
    },
    [canAccessInspections]
  );

  const refreshInspectionCheckpoints = useCallback(
    async (params = {}) => {
      if (!canAccessInspections) {
        setInspectionCheckpoints([]);
        return [];
      }
      try {
        const list = await inspectionApiService.fetchCheckpoints(params);
        setInspectionCheckpoints(list);
        return list;
      } catch {
        return [];
      }
    },
    [canAccessInspections]
  );

  useEffect(() => {
    if (!isAuthenticated || !canViewMachines) {
      return undefined;
    }

    let isMounted = true;

    const loadMachines = async () => {
      try {
        const { machines: fetched, filters } = await machineService.fetchMachines({
          page_size: 500,
        });
        if (isMounted) {
          setMachines(fetched);
          if (filters) {
            setMachineFilterOptions(filters);
          }
          setMachinesError('');
        }
      } catch (err) {
        if (isMounted) {
          setMachinesError(
            err?.message || 'Unable to load machine master records from backend.'
          );
        }
      } finally {
        if (isMounted) {
          setIsMachinesLoading(false);
        }
      }
    };

    loadMachines();

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, canViewMachines]);

  useEffect(() => {
    if (!canAccessInspections) {
      return undefined;
    }

    let isMounted = true;
    const loadInspections = async () => {
      setIsInspectionsLoading(true);
      setInspectionsError('');
      const [inspRes, cpRes] = await Promise.allSettled([
        inspectionApiService.fetchInspections(),
        inspectionApiService.fetchCheckpoints(),
      ]);
      if (!isMounted) return;
      if (inspRes.status === 'fulfilled') {
        setInspections(inspRes.value.items);
      } else {
        setInspectionsError(
          extractInspectionApiError(
            inspRes.reason,
            'Unable to load machine inspections from server.'
          )
        );
      }
      if (cpRes.status === 'fulfilled') {
        setInspectionCheckpoints(cpRes.value);
      }
      setIsInspectionsLoading(false);
    };

    loadInspections();
    return () => {
      isMounted = false;
    };
  }, [canAccessInspections]);

  // Derived views from single API-backed `inspections` list
  const inspectionSchedules = useMemo(
    () => (canAccessInspections ? inspections : []),
    [canAccessInspections, inspections]
  );
  const machineChecksheets = useMemo(
    () => (canAccessInspections ? inspections : []),
    [canAccessInspections, inspections]
  );
  const inspectionTasks = useMemo(
    () =>
      (canAccessInspections ? inspections : []).map((rec) => ({
        taskId: rec.recordId,
        scheduleId: rec.scheduleId,
        machineId: rec.machineId,
        machineName: rec.machineName,
        frequency: rec.frequency,
        scheduledDueDate: rec.scheduledDueDate,
        technicianId: rec.technicianId,
        technicianCode: rec.technicianCode,
        technicianName: rec.technicianName,
        checksheetRecordId: rec.recordId,
        status: rec.status,
      })),
    [canAccessInspections, inspections]
  );

  // Machine & Sub-Machine CRUD (unchanged)
  const addMachine = async (newMachine) => {
    const created = await machineService.createMachine(newMachine);
    if (created) {
      setMachines((prev) => [created, ...prev]);
    }
    return created;
  };

  const updateMachine = async (machineId, updatedFields) => {
    const updated = await machineService.updateMachine(machineId, updatedFields);
    if (updated) {
      setMachines((prev) =>
        prev.map((m) => (m.id === machineId ? updated : m))
      );
    }
    return updated;
  };

  const changeMachineStatus = async (machineId, status) => {
    const updated = await machineService.updateMachineStatus(machineId, status);
    if (updated) {
      setMachines((prev) =>
        prev.map((m) => (m.id === machineId ? updated : m))
      );
    }
    return updated;
  };

  const deactivateMachine = async (machineId) => {
    const updated = await machineService.deactivateMachine(machineId);
    setMachines((prev) => prev.filter((m) => m.id !== machineId));
    return updated;
  };

  const bulkDeleteMachines = async (machineIds = []) => {
    const res = await machineService.bulkDeleteMachines(machineIds);
    const idSet = new Set(machineIds.map(String));
    setMachines((prev) => prev.filter((m) => !idSet.has(String(m.id))));
    return res;
  };

  const fetchMainMachines = useCallback(
    () => machineService.fetchMainMachines(),
    []
  );

  const fetchMachinesByMainMachine = useCallback(
    (mainMachine, opts) =>
      machineService.fetchMachinesByMainMachine(mainMachine, opts),
    []
  );

  const fetchSubMachines = useCallback(
    (params) => machineService.fetchSubMachines(params),
    []
  );

  const fetchMachineSubMachines = useCallback(
    (machineId, params) =>
      machineService.fetchMachineSubMachines(machineId, params),
    []
  );

  const fetchSubMachineById = useCallback(
    (subMachineId) => machineService.fetchSubMachineById(subMachineId),
    []
  );

  const createSubMachine = async (payload) => {
    const created = await machineService.createSubMachine(payload);
    await refreshMachines();
    return created;
  };

  const createMachineSubMachine = async (machineId, payload) => {
    const created = await machineService.createMachineSubMachine(
      machineId,
      payload
    );
    await refreshMachines();
    return created;
  };

  const updateSubMachine = async (subMachineId, payload) => {
    const updated = await machineService.updateSubMachine(subMachineId, payload);
    await refreshMachines();
    return updated;
  };

  const deleteSubMachine = async (subMachineId) => {
    const res = await machineService.deleteSubMachine(subMachineId);
    await refreshMachines();
    return res;
  };

  const bulkDeleteSubMachines = async (subMachineIds = []) => {
    const res = await machineService.bulkDeleteSubMachines(subMachineIds);
    await refreshMachines();
    return res;
  };

  const fetchMachineHistoryCard = useCallback(
    (machineId, params) =>
      machineService.fetchMachineHistoryCard(machineId, params),
    []
  );

  // GET /api/inspections/{inspection_identifier}
  const fetchInspectionById = useCallback(
    async (inspectionIdentifier) => {
      const record = await inspectionApiService.fetchInspectionById(
        inspectionIdentifier
      );
      if (record) upsertLocalInspection(record);
      return record;
    },
    [upsertLocalInspection]
  );

  // POST /api/pm/daily (Admin / Engineer creates Daily/Weekly/Monthly PM schedule)
  const addInspectionSchedule = useCallback(
    async (schedulePayload) => {
      try {
        const startDate = String(
          schedulePayload.startDate || schedulePayload.scheduledDate || ''
        ).trim();
        const endDate = String(
          schedulePayload.stopDate || schedulePayload.endDate || ''
        ).trim();
        const monthYear = String(
          schedulePayload.monthYear || startDate || ''
        ).slice(0, 7);
        const payload = {
          machine_id: Number(schedulePayload.machineId) || schedulePayload.machineId,
          ...(schedulePayload.subMachineId
            ? {
                sub_machine_id:
                  Number(schedulePayload.subMachineId) ||
                  schedulePayload.subMachineId,
              }
            : {}),
          month_year: monthYear,
          ...(startDate ? { start_date: startDate } : {}),
          ...(endDate ? { end_date: endDate } : {}),
          ...(startDate
            ? {
                entries_data: {
                  startDate,
                  ...(endDate ? { endDate } : {}),
                },
              }
            : {}),
          frequency: schedulePayload.frequency || 'Daily',
          assigned_technician_id:
            schedulePayload.technicianId ?? schedulePayload.assigned_to ?? null,
          assigned_engineer_id: schedulePayload.engineerId ?? null,
        };
        const res = await inspectionApiService.createInspection(payload);
        if (res.inspection) upsertLocalInspection(res.inspection);
        await refreshInspections();
        return { ok: true, schedule: res.inspection, message: res.message };
      } catch (err) {
        return {
          ok: false,
          error: extractInspectionApiError(
            err,
            'Could not create inspection schedule.'
          ),
        };
      }
    },
    [upsertLocalInspection, refreshInspections]
  );

  // PUT /api/pm/daily/{daily_pm_identifier}
  const updateInspectionSchedule = useCallback(
    async (scheduleId, updates) => {
      try {
        const startDate = String(
          updates.startDate || updates.scheduledDate || ''
        ).trim();
        const endDate = String(updates.stopDate || updates.endDate || '').trim();
        const monthYear =
          updates.monthYear || startDate
            ? String(updates.monthYear || startDate).slice(0, 7)
            : undefined;
        const payload = {
          machine_id: updates.machineId
            ? Number(updates.machineId) || updates.machineId
            : undefined,
          month_year: monthYear,
          ...(startDate ? { start_date: startDate } : {}),
          ...(endDate ? { end_date: endDate } : {}),
          frequency: updates.frequency,
          assigned_technician_id:
            updates.technicianId ?? updates.assigned_to ?? null,
          assigned_engineer_id: updates.engineerId ?? undefined,
        };
        const res = await inspectionApiService.updateInspectionSchedule(
          scheduleId,
          payload
        );
        if (res.inspection) upsertLocalInspection(res.inspection);
        await refreshInspections();
        return { ok: true, schedule: res.inspection, message: res.message };
      } catch (err) {
        return {
          ok: false,
          error: extractInspectionApiError(
            err,
            'Could not update inspection schedule.'
          ),
        };
      }
    },
    [upsertLocalInspection, refreshInspections]
  );

  // DELETE /api/inspections/{inspection_identifier}
  const deleteInspectionSchedule = useCallback(
    async (scheduleId) => {
      try {
        const res = await inspectionApiService.deleteInspectionSchedule(scheduleId);
        setInspections((prev) =>
          prev.filter(
            (r) =>
              r.scheduleId !== scheduleId &&
              String(r.inspection_id) !== String(scheduleId)
          )
        );
        await refreshInspections();
        return { ok: true, message: res.message };
      } catch (err) {
        return {
          ok: false,
          error: extractInspectionApiError(
            err,
            'Could not delete inspection schedule.'
          ),
        };
      }
    },
    [refreshInspections]
  );

  // PATCH /api/pm/daily/{daily_pm_identifier}/fill (Technician saves draft)
  const saveChecksheetDraft = useCallback(
    async (draftPayload, actor) => {
      const targetId = draftPayload.recordId || draftPayload.scheduleId || draftPayload.taskId;
      if (!targetId) {
        throw new Error('No inspection schedule ID found to save draft.');
      }
      const apiPayload = buildInspectionFillPayload(
        draftPayload,
        actor?.fullName || actor?.name || ''
      );
      const res = await inspectionApiService.fillInspectionChecksheet(
        targetId,
        apiPayload
      );
      if (res.inspection) upsertLocalInspection(res.inspection);
      const freshDetail = await inspectionApiService
        .fetchInspectionById(targetId)
        .catch(() => null);
      if (freshDetail) upsertLocalInspection(freshDetail);
      await refreshInspections();
      return freshDetail || res.inspection;
    },
    [upsertLocalInspection, refreshInspections]
  );

  // PATCH /api/pm/daily/{daily_pm_identifier}/submit (Technician submits)
  const submitMachineChecksheet = useCallback(
    async (payload, actor) => {
      const targetId = payload.recordId || payload.scheduleId || payload.taskId;
      if (!targetId) {
        throw new Error('No inspection schedule ID found to submit.');
      }
      const apiPayload = buildInspectionFillPayload(
        payload,
        actor?.fullName || actor?.name || ''
      );
      const res = await inspectionApiService.submitInspectionChecksheet(
        targetId,
        apiPayload
      );
      if (res.inspection) upsertLocalInspection(res.inspection);
      const freshDetail = await inspectionApiService
        .fetchInspectionById(targetId)
        .catch(() => null);
      if (freshDetail) upsertLocalInspection(freshDetail);
      await refreshInspections();
      return freshDetail || res.inspection;
    },
    [upsertLocalInspection, refreshInspections]
  );

  // PATCH /api/pm/daily/{daily_pm_identifier}/review (Engineer reviews & forwards to Admin)
  const engineerApproveChecksheet = useCallback(
    async (
      recordId,
      engineerRemarks,
      actor,
      observationsMap = null,
      verifiedByMap = null
    ) => {
      const actorName = actor?.fullName || actor?.name || 'Engineer';
      const initial = getInitials(actorName);
      const serializedObsRows = serializeFlatObservationsToRows(observationsMap || {});
      const encodedRemarks = encodeEngineerRemarksWithObservations(
        engineerRemarks,
        observationsMap,
        verifiedByMap
      );
      const res = await inspectionApiService.reviewInspectionChecksheet(
        recordId,
        {
          engineer_remarks: encodedRemarks,
          verified_by_initial: initial || null,
          ...(verifiedByMap && Object.keys(verifiedByMap).length > 0
            ? { verified_by_initials: verifiedByMap }
            : {}),
          ...(serializedObsRows.length > 0
            ? {
                observations_data: serializedObsRows,
                observations: serializedObsRows,
              }
            : {}),
        }
      );
      if (res.inspection) upsertLocalInspection(res.inspection);
      const freshDetail = await inspectionApiService
        .fetchInspectionById(recordId)
        .catch(() => null);
      if (freshDetail) upsertLocalInspection(freshDetail);
      await refreshInspections();
      return freshDetail || res.inspection;
    },
    [upsertLocalInspection, refreshInspections]
  );

  // PATCH /api/pm/daily/{daily_pm_identifier}/close (with /approve fallback) — Admin final approve/close
  const adminApproveChecksheet = useCallback(
    async (
      recordId,
      adminRemarks,
      actor,
      observationsMap = null,
      revisions = null
    ) => {
      const baseAdminRemarks =
        String(adminRemarks || '').trim() ||
        'Approved and closed by Admin.';
      const serializedObsRows = serializeFlatObservationsToRows(
        observationsMap || {}
      );
      const serializedRevRows = serializeRevisionHistoryRows(revisions || []);
      const encodedAdminRemarks = encodeAdminRemarksWithTables(
        baseAdminRemarks,
        observationsMap,
        revisions
      );
      const payload = {
        approved_by: actor?.fullName || actor?.name || 'Admin',
        admin_remarks: encodedAdminRemarks || baseAdminRemarks,
        ...(serializedObsRows.length > 0
          ? {
              observations_data: serializedObsRows,
              observations: serializedObsRows,
            }
          : {}),
        ...(serializedRevRows.length > 0
          ? {
              revision_history: serializedRevRows,
              revisions: serializedRevRows,
            }
          : {}),
      };
      let res;
      try {
        res = await inspectionApiService.closeInspectionChecksheet(
          recordId,
          payload
        );
      } catch (closeErr) {
        if (closeErr?.statusCode === 404 || closeErr?.statusCode === 405) {
          res = await inspectionApiService.approveInspectionChecksheet(
            recordId,
            payload
          );
        } else {
          throw closeErr;
        }
      }
      if (res.inspection) upsertLocalInspection(res.inspection);
      const freshDetail = await inspectionApiService
        .fetchInspectionById(recordId)
        .catch(() => null);
      if (freshDetail) upsertLocalInspection(freshDetail);
      await refreshInspections();
      return freshDetail || res.inspection;
    },
    [upsertLocalInspection, refreshInspections]
  );

  // PATCH /api/pm/daily/{daily_pm_identifier}/reject (Engineer or Admin rejects checksheet)
  const rejectInspectionChecksheet = useCallback(
    async (
      recordId,
      rejectedByRole = 'Engineer',
      remarks = '',
      actor = null,
      observationsMap = null,
      revisions = null
    ) => {
      const isAdminReject =
        String(rejectedByRole || '').trim().toLowerCase() === 'admin';
      const actorName = actor?.fullName || actor?.name || rejectedByRole;
      const trimmedRemarks =
        String(remarks || '').trim() ||
        (isAdminReject
          ? 'Rejected by Admin. Please re-fill and re-submit.'
          : 'Rejected by Engineer. Please re-fill and re-submit.');
      const serializedObsRows = serializeFlatObservationsToRows(
        observationsMap || {}
      );
      const serializedRevRows = serializeRevisionHistoryRows(revisions || []);
      const encodedRemarks = isAdminReject
        ? encodeAdminRemarksWithTables(
            trimmedRemarks,
            observationsMap,
            revisions
          )
        : encodeEngineerRemarksWithObservations(
            trimmedRemarks,
            observationsMap
          );
      const payload = {
        rejection_reason: encodedRemarks || trimmedRemarks,
        remarks: encodedRemarks || trimmedRemarks,
        ...(isAdminReject
          ? {
              admin_remarks: encodedRemarks || trimmedRemarks,
              approved_by: actorName,
            }
          : { engineer_remarks: encodedRemarks || trimmedRemarks }),
        ...(serializedObsRows.length > 0
          ? {
              observations_data: serializedObsRows,
              observations: serializedObsRows,
            }
          : {}),
        ...(isAdminReject && serializedRevRows.length > 0
          ? {
              revision_history: serializedRevRows,
              revisions: serializedRevRows,
            }
          : {}),
      };
      const res = await inspectionApiService.rejectInspectionChecksheet(
        recordId,
        payload
      );
      if (res.inspection) upsertLocalInspection(res.inspection);
      const freshDetail = await inspectionApiService
        .fetchInspectionById(recordId)
        .catch(() => null);
      if (freshDetail) upsertLocalInspection(freshDetail);
      await refreshInspections();
      return res.inspection;
    },
    [upsertLocalInspection, refreshInspections]
  );

  return (
    <MachineContext.Provider
      value={{
        machines,
        machineFilterOptions,
        isMachinesLoading,
        machinesError,
        refreshMachines,
        addMachine,
        updateMachine,
        changeMachineStatus,
        deactivateMachine,
        bulkDeleteMachines,
        fetchMainMachines,
        fetchMachinesByMainMachine,
        fetchSubMachines,
        fetchMachineSubMachines,
        fetchSubMachineById,
        createSubMachine,
        createMachineSubMachine,
        updateSubMachine,
        deleteSubMachine,
        bulkDeleteSubMachines,
        fetchMachineHistoryCard,
        machineChecksheets,
        inspectionSchedules,
        inspectionTasks,
        inspectionCheckpoints,
        isInspectionsLoading,
        inspectionsError: canAccessInspections ? inspectionsError : '',
        refreshInspections,
        refreshInspectionCheckpoints,
        fetchInspectionById,
        addInspectionSchedule,
        updateInspectionSchedule,
        deleteInspectionSchedule,
        saveChecksheetDraft,
        submitMachineChecksheet,
        engineerApproveChecksheet,
        adminApproveChecksheet,
        rejectInspectionChecksheet,
      }}
    >
      {children}
    </MachineContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useMachines = () => {
  const context = useContext(MachineContext);
  if (!context) {
    throw new Error('useMachines must be used within a MachineProvider');
  }
  return context;
};
