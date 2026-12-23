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
  extractInspectionApiError,
} from '../features/machines/inspectionApiService';
import {
  USE_TEMP_LOCAL_PM_STORAGE,
  loadTempInspectionItems,
  createTempInspectionRecord,
  updateTempInspectionRecord,
  deleteTempInspectionRecord,
  fillTempInspectionRecord,
  submitTempInspectionRecord,
  reviewTempInspectionRecord,
  closeTempInspectionRecord,
  rejectTempInspectionRecord,
} from '../features/maintenance/pmTempStorage';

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
  const [inspections, setInspections] = useState(() =>
    USE_TEMP_LOCAL_PM_STORAGE ? loadTempInspectionItems() : []
  );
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

      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const stored = loadTempInspectionItems();
        setInspections(stored);
        setInspectionsError('');
        setIsInspectionsLoading(false);
        return stored;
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
    if (!canAccessInspections || USE_TEMP_LOCAL_PM_STORAGE) {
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
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const stored = loadTempInspectionItems();
        setInspections(stored);
        return (
          stored.find(
            (r) =>
              r.recordId === inspectionIdentifier ||
              r.scheduleId === inspectionIdentifier ||
              String(r.inspection_id) === String(inspectionIdentifier)
          ) || null
        );
      }
      const record = await inspectionApiService.fetchInspectionById(
        inspectionIdentifier
      );
      if (record) upsertLocalInspection(record);
      return record;
    },
    [upsertLocalInspection]
  );

  // POST /api/inspections (Admin / Engineer creates inspection schedule)
  const addInspectionSchedule = useCallback(
    async (schedulePayload) => {
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { record, inspectionItems } =
          createTempInspectionRecord(schedulePayload);
        setInspections(inspectionItems);
        return {
          ok: true,
          schedule: record,
          message: `${record.scheduleId} (${record.machineId} • ${record.frequency}) scheduled successfully.`,
        };
      }
      try {
        const monthYear = String(
          schedulePayload.monthYear || schedulePayload.startDate || ''
        ).slice(0, 7);
        const payload = {
          machine_id: Number(schedulePayload.machineId) || schedulePayload.machineId,
          month_year: monthYear,
          frequency: schedulePayload.frequency || 'Daily',
          assigned_technician_id:
            schedulePayload.technicianId ?? schedulePayload.assigned_to ?? null,
          assigned_engineer_id: schedulePayload.engineerId ?? null,
        };
        const res = await inspectionApiService.createInspection(payload);
        if (res.inspection) upsertLocalInspection(res.inspection);
        void refreshInspections();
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

  // PUT /api/inspections/{inspection_identifier}
  const updateInspectionSchedule = useCallback(
    async (scheduleId, updates) => {
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { record, inspectionItems } = updateTempInspectionRecord(
          scheduleId,
          updates
        );
        setInspections(inspectionItems);
        return {
          ok: true,
          schedule: record,
          message: `${scheduleId} updated successfully.`,
        };
      }
      try {
        const monthYear = updates.monthYear || updates.startDate
          ? String(updates.monthYear || updates.startDate).slice(0, 7)
          : undefined;
        const payload = {
          machine_id: updates.machineId
            ? Number(updates.machineId) || updates.machineId
            : undefined,
          month_year: monthYear,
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
        void refreshInspections();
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
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { inspectionItems } = deleteTempInspectionRecord(scheduleId);
        setInspections(inspectionItems);
        return { ok: true, message: `${scheduleId} deleted successfully.` };
      }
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

  // PATCH /api/inspections/{inspection_identifier}/fill (Technician saves draft)
  const saveChecksheetDraft = useCallback(
    async (draftPayload, actor) => {
      const targetId = draftPayload.recordId || draftPayload.scheduleId || draftPayload.taskId;
      if (!targetId) {
        throw new Error('No inspection schedule ID found to save draft.');
      }
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { record, inspectionItems } = fillTempInspectionRecord(
          targetId,
          draftPayload,
          actor?.fullName || actor?.name || ''
        );
        setInspections(inspectionItems);
        return record;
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
      await refreshInspections();
      return res.inspection;
    },
    [upsertLocalInspection, refreshInspections]
  );

  // PATCH /api/inspections/{inspection_identifier}/submit (Technician submits)
  const submitMachineChecksheet = useCallback(
    async (payload, actor) => {
      const targetId = payload.recordId || payload.scheduleId || payload.taskId;
      if (!targetId) {
        throw new Error('No inspection schedule ID found to submit.');
      }
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { record, inspectionItems } = submitTempInspectionRecord(
          targetId,
          payload,
          actor?.fullName || actor?.name || ''
        );
        setInspections(inspectionItems);
        return record;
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
      await refreshInspections();
      return res.inspection;
    },
    [upsertLocalInspection, refreshInspections]
  );

  // PATCH /api/inspections/{inspection_identifier}/review (Engineer reviews & forwards to Admin)
  const engineerApproveChecksheet = useCallback(
    async (recordId, engineerRemarks, actor) => {
      const actorName = actor?.fullName || actor?.name || 'Engineer';
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { record, inspectionItems } = reviewTempInspectionRecord(
          recordId,
          engineerRemarks,
          actorName
        );
        setInspections(inspectionItems);
        return record;
      }
      const initial = actorName
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 6);
      const res = await inspectionApiService.reviewInspectionChecksheet(
        recordId,
        {
          engineer_remarks: String(engineerRemarks || '').trim() || null,
          verified_by_initial: initial || null,
        }
      );
      if (res.inspection) upsertLocalInspection(res.inspection);
      await refreshInspections();
      return res.inspection;
    },
    [upsertLocalInspection, refreshInspections]
  );

  // PATCH /api/inspections/{inspection_identifier}/close (with /approve fallback) — Admin final approve/close
  const adminApproveChecksheet = useCallback(
    async (recordId, adminRemarks, actor) => {
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { record, inspectionItems } = closeTempInspectionRecord(
          recordId,
          adminRemarks,
          actor?.fullName || actor?.name || 'Admin'
        );
        setInspections(inspectionItems);
        return record;
      }
      const payload = {
        approved_by: actor?.fullName || actor?.name || 'Admin',
        admin_remarks:
          String(adminRemarks || '').trim() ||
          'Approved and closed by Admin.',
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
      await refreshInspections();
      return res.inspection;
    },
    [upsertLocalInspection, refreshInspections]
  );

  // PATCH /api/inspections/{inspection_identifier}/reject (Engineer or Admin rejects Inspection checksheet)
  const rejectInspectionChecksheet = useCallback(
    async (recordId, rejectedByRole = 'Engineer', remarks = '', actor = null) => {
      if (USE_TEMP_LOCAL_PM_STORAGE) {
        const { record, inspectionItems } = rejectTempInspectionRecord(
          recordId,
          rejectedByRole,
          remarks
        );
        setInspections(inspectionItems);
        return record;
      }
      const isAdminReject =
        String(rejectedByRole || '').trim().toLowerCase() === 'admin';
      const actorName = actor?.fullName || actor?.name || rejectedByRole;
      const trimmedRemarks =
        String(remarks || '').trim() ||
        (isAdminReject
          ? 'Rejected by Admin. Please re-fill and re-submit.'
          : 'Rejected by Engineer. Please re-fill and re-submit.');
      const payload = {
        rejection_reason: trimmedRemarks,
        remarks: trimmedRemarks,
        ...(isAdminReject
          ? { admin_remarks: trimmedRemarks, approved_by: actorName }
          : { engineer_remarks: trimmedRemarks }),
      };
      const res = await inspectionApiService.rejectInspectionChecksheet(
        recordId,
        payload
      );
      if (res.inspection) upsertLocalInspection(res.inspection);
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
