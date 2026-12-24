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
  buildAuxiliaryPmFillPayload,
  resolveAuxiliaryApiType,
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
        const [dailyRes, auxRes] = await Promise.allSettled([
          inspectionApiService.fetchInspections(params),
          inspectionApiService.fetchAuxiliaryPms(params),
        ]);
        const merged = [];
        const errors = [];
        if (dailyRes.status === 'fulfilled') {
          merged.push(...(dailyRes.value.items || []));
        } else {
          errors.push(
            extractInspectionApiError(
              dailyRes.reason,
              'Unable to load daily PM schedules from server.'
            )
          );
        }
        if (auxRes.status === 'fulfilled') {
          merged.push(...(auxRes.value.items || []));
        } else if (auxRes.reason?.statusCode !== 404) {
          errors.push(
            extractInspectionApiError(
              auxRes.reason,
              'Unable to load auxiliary PM schedules from server.'
            )
          );
        }
        setInspections(merged);
        if (errors.length > 0 && merged.length === 0) {
          setInspectionsError(errors.join(' • '));
        }
        return merged;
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
      const [dailyRes, auxRes, cpRes] = await Promise.allSettled([
        inspectionApiService.fetchInspections(),
        inspectionApiService.fetchAuxiliaryPms(),
        inspectionApiService.fetchCheckpoints(),
      ]);
      if (!isMounted) return;
      const merged = [];
      const errors = [];
      if (dailyRes.status === 'fulfilled') {
        merged.push(...(dailyRes.value.items || []));
      } else {
        errors.push(
          extractInspectionApiError(
            dailyRes.reason,
            'Unable to load machine inspections from server.'
          )
        );
      }
      if (auxRes.status === 'fulfilled') {
        merged.push(...(auxRes.value.items || []));
      } else if (auxRes.reason?.statusCode !== 404) {
        errors.push(
          extractInspectionApiError(
            auxRes.reason,
            'Unable to load auxiliary PM checksheets from server.'
          )
        );
      }
      setInspections(merged);
      if (errors.length > 0 && merged.length === 0) {
        setInspectionsError(errors.join(' • '));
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
        isAuxiliaryPm: Boolean(rec.isAuxiliaryPm),
        auxiliaryType: rec.auxiliaryType || '',
        machineId: rec.machineId,
        machineName: rec.machineName,
        subMachineId: rec.subMachineId ?? null,
        subMachineName: rec.subMachineName || '',
        subCategory: rec.subCategory || '',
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

  const isAuxiliaryRecordId = useCallback(
    (identifier, explicitFlag = false) => {
      if (explicitFlag) return true;
      const idStr = String(identifier || '').trim();
      if (!idStr) return false;
      const found = inspections.find(
        (r) =>
          r.recordId === idStr ||
          r.scheduleId === idStr ||
          r.aux_pm_code === idStr ||
          (r.aux_pm_id != null && String(r.aux_pm_id) === idStr)
      );
      return Boolean(found?.isAuxiliaryPm);
    },
    [inspections]
  );

  // GET /api/pm/daily/{id} OR /api/pm/auxiliary/{id}
  const fetchInspectionById = useCallback(
    async (inspectionIdentifier, options = {}) => {
      const preferAux = isAuxiliaryRecordId(
        inspectionIdentifier,
        Boolean(options?.isAuxiliaryPm)
      );
      if (preferAux) {
        const record = await inspectionApiService.fetchAuxiliaryPmById(
          inspectionIdentifier
        );
        if (record) upsertLocalInspection(record);
        return record;
      }
      try {
        const record = await inspectionApiService.fetchInspectionById(
          inspectionIdentifier
        );
        if (record) upsertLocalInspection(record);
        return record;
      } catch (err) {
        if (err?.statusCode === 404 || err?.status === 404) {
          const auxRecord = await inspectionApiService.fetchAuxiliaryPmById(
            inspectionIdentifier
          );
          if (auxRecord) upsertLocalInspection(auxRecord);
          return auxRecord;
        }
        throw err;
      }
    },
    [isAuxiliaryRecordId, upsertLocalInspection]
  );

  // POST /api/pm/daily OR POST /api/pm/auxiliary (strictly MTC / Hopper Dryer / Twin Loader × D/W/M)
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
        const auxApiType = resolveAuxiliaryApiType(
          schedulePayload.auxiliaryType,
          schedulePayload.subMachineName,
          schedulePayload.subCategory
        );

        if (auxApiType) {
          const auxPayload = {
            machine_id:
              Number(schedulePayload.machineId) || schedulePayload.machineId,
            ...(schedulePayload.subMachineId
              ? {
                  sub_machine_id:
                    Number(schedulePayload.subMachineId) ||
                    schedulePayload.subMachineId,
                }
              : {}),
            auxiliary_type: auxApiType,
            month_year: monthYear,
            ...(startDate ? { start_date: startDate } : {}),
            ...(endDate ? { end_date: endDate } : {}),
            ...(startDate || endDate
              ? {
                  performed_by_initials: {
                    ...(startDate ? { _startDate: startDate } : {}),
                    ...(endDate ? { _endDate: endDate } : {}),
                  },
                }
              : {}),
            frequency: schedulePayload.frequency || 'Daily',
            assigned_technician_id:
              schedulePayload.technicianId ?? schedulePayload.assigned_to ?? null,
            assigned_engineer_id: schedulePayload.engineerId ?? null,
          };
          const res = await inspectionApiService.createAuxiliaryPm(auxPayload);
          if (res.inspection) upsertLocalInspection(res.inspection);
          await refreshInspections();
          return { ok: true, schedule: res.inspection, message: res.message };
        }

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

  // PUT /api/pm/daily/{id} OR PUT /api/pm/auxiliary/{id}
  const updateInspectionSchedule = useCallback(
    async (scheduleId, updates) => {
      try {
        const isAux = isAuxiliaryRecordId(scheduleId, Boolean(updates?.isAuxiliaryPm));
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
        const res = isAux
          ? await inspectionApiService.updateAuxiliaryPmSchedule(scheduleId, payload)
          : await inspectionApiService.updateInspectionSchedule(scheduleId, payload);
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
    [isAuxiliaryRecordId, upsertLocalInspection, refreshInspections]
  );

  // DELETE /api/pm/daily/{id} OR DELETE /api/pm/auxiliary/{id}
  const deleteInspectionSchedule = useCallback(
    async (scheduleId) => {
      try {
        const isAux = isAuxiliaryRecordId(scheduleId);
        const res = isAux
          ? await inspectionApiService.deleteAuxiliaryPmSchedule(scheduleId)
          : await inspectionApiService.deleteInspectionSchedule(scheduleId);
        setInspections((prev) =>
          prev.filter(
            (r) =>
              r.scheduleId !== scheduleId &&
              String(r.inspection_id) !== String(scheduleId) &&
              String(r.aux_pm_id ?? '') !== String(scheduleId)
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
    [isAuxiliaryRecordId, refreshInspections]
  );

  // PATCH /api/pm/daily/{id}/fill OR /api/pm/auxiliary/{id}/fill
  const saveChecksheetDraft = useCallback(
    async (draftPayload, actor) => {
      const targetId = draftPayload.recordId || draftPayload.scheduleId || draftPayload.taskId;
      if (!targetId) {
        throw new Error('No inspection schedule ID found to save draft.');
      }
      const isAux = isAuxiliaryRecordId(targetId, Boolean(draftPayload?.isAuxiliaryPm));
      const actorName = actor?.fullName || actor?.name || '';
      const apiPayload = isAux
        ? buildAuxiliaryPmFillPayload(draftPayload, actorName)
        : buildInspectionFillPayload(draftPayload, actorName);
      const res = isAux
        ? await inspectionApiService.fillAuxiliaryPmChecksheet(targetId, apiPayload)
        : await inspectionApiService.fillInspectionChecksheet(targetId, apiPayload);
      if (res.inspection) upsertLocalInspection(res.inspection);
      const freshDetail = await (isAux
        ? inspectionApiService.fetchAuxiliaryPmById(targetId)
        : inspectionApiService.fetchInspectionById(targetId)
      ).catch(() => null);
      await refreshInspections();
      if (freshDetail) upsertLocalInspection(freshDetail);
      return freshDetail || res.inspection;
    },
    [isAuxiliaryRecordId, upsertLocalInspection, refreshInspections]
  );

  // PATCH /api/pm/daily/{id}/submit OR /api/pm/auxiliary/{id}/submit
  const submitMachineChecksheet = useCallback(
    async (payload, actor) => {
      const targetId = payload.recordId || payload.scheduleId || payload.taskId;
      if (!targetId) {
        throw new Error('No inspection schedule ID found to submit.');
      }
      const isAux = isAuxiliaryRecordId(targetId, Boolean(payload?.isAuxiliaryPm));
      const actorName = actor?.fullName || actor?.name || '';
      const apiPayload = isAux
        ? buildAuxiliaryPmFillPayload(payload, actorName)
        : buildInspectionFillPayload(payload, actorName);
      const res = isAux
        ? await inspectionApiService.submitAuxiliaryPmChecksheet(targetId, apiPayload)
        : await inspectionApiService.submitInspectionChecksheet(targetId, apiPayload);
      if (res.inspection) upsertLocalInspection(res.inspection);
      const freshDetail = await (isAux
        ? inspectionApiService.fetchAuxiliaryPmById(targetId)
        : inspectionApiService.fetchInspectionById(targetId)
      ).catch(() => null);
      await refreshInspections();
      if (freshDetail) upsertLocalInspection(freshDetail);
      return freshDetail || res.inspection;
    },
    [isAuxiliaryRecordId, upsertLocalInspection, refreshInspections]
  );

  // PATCH /api/pm/daily/{id}/review OR /api/pm/auxiliary/{id}/review
  const engineerApproveChecksheet = useCallback(
    async (
      recordId,
      engineerRemarks,
      actor,
      observationsMap = null,
      verifiedByMap = null
    ) => {
      const isAux = isAuxiliaryRecordId(recordId);
      const actorName = actor?.fullName || actor?.name || 'Engineer';
      const initial = getInitials(actorName);
      const serializedObsRows = serializeFlatObservationsToRows(observationsMap || {});
      const cleanRemarks = String(engineerRemarks || '').trim() || null;
      const reviewPayload = isAux
        ? {
            engineer_remarks: cleanRemarks,
            ...(verifiedByMap && Object.keys(verifiedByMap).length > 0
              ? { verified_by_initials: verifiedByMap }
              : {}),
            observations: serializedObsRows.map((row) => ({
              row_no: row.row,
              obs_date: row.obs_date || null,
              cp_no: row.cp_no || null,
              observation_and_actions: row.observation_and_action || '',
            })),
          }
        : {
            engineer_remarks: cleanRemarks,
            verified_by_initial: initial || null,
            ...(verifiedByMap && Object.keys(verifiedByMap).length > 0
              ? { verified_by_initials: verifiedByMap }
              : {}),
            observations_data: serializedObsRows,
          };
      const res = isAux
        ? await inspectionApiService.reviewAuxiliaryPmChecksheet(recordId, reviewPayload)
        : await inspectionApiService.reviewInspectionChecksheet(recordId, reviewPayload);
      if (res.inspection) upsertLocalInspection(res.inspection);
      const freshDetail = await (isAux
        ? inspectionApiService.fetchAuxiliaryPmById(recordId)
        : inspectionApiService.fetchInspectionById(recordId)
      ).catch(() => null);
      await refreshInspections();
      if (freshDetail) upsertLocalInspection(freshDetail);
      return freshDetail || res.inspection;
    },
    [isAuxiliaryRecordId, upsertLocalInspection, refreshInspections]
  );

  // PATCH /api/pm/daily/{id}/close|/approve OR /api/pm/auxiliary/{id}/close|/approve
  const adminApproveChecksheet = useCallback(
    async (
      recordId,
      adminRemarks,
      actor,
      observationsMap = null,
      revisions = null
    ) => {
      const isAux = isAuxiliaryRecordId(recordId);
      const baseAdminRemarks =
        String(adminRemarks || '').trim() ||
        'Approved and closed by Admin.';
      const serializedObsRows = serializeFlatObservationsToRows(
        observationsMap || {}
      );
      const serializedRevRows = serializeRevisionHistoryRows(revisions || []);
      const payload = isAux
        ? {
            approved_by: actor?.fullName || actor?.name || 'Admin',
            admin_remarks: baseAdminRemarks,
            observations: serializedObsRows.map((row) => ({
              row_no: row.row,
              obs_date: row.obs_date || null,
              cp_no: row.cp_no || null,
              observation_and_actions: row.observation_and_action || '',
            })),
            revisions_data: serializedRevRows,
          }
        : {
            approved_by: actor?.fullName || actor?.name || 'Admin',
            admin_remarks: baseAdminRemarks,
            observations_data: serializedObsRows,
            revisions: serializedRevRows,
          };
      let res;
      try {
        res = isAux
          ? await inspectionApiService.closeAuxiliaryPmChecksheet(recordId, payload)
          : await inspectionApiService.closeInspectionChecksheet(recordId, payload);
      } catch (closeErr) {
        if (closeErr?.statusCode === 404 || closeErr?.statusCode === 405) {
          res = isAux
            ? await inspectionApiService.approveAuxiliaryPmChecksheet(recordId, payload)
            : await inspectionApiService.approveInspectionChecksheet(recordId, payload);
        } else {
          throw closeErr;
        }
      }
      if (res.inspection) upsertLocalInspection(res.inspection);
      const freshDetail = await (isAux
        ? inspectionApiService.fetchAuxiliaryPmById(recordId)
        : inspectionApiService.fetchInspectionById(recordId)
      ).catch(() => null);
      await refreshInspections();
      if (freshDetail) upsertLocalInspection(freshDetail);
      return freshDetail || res.inspection;
    },
    [isAuxiliaryRecordId, upsertLocalInspection, refreshInspections]
  );

  // PATCH /api/pm/daily/{id}/reject OR /api/pm/auxiliary/{id}/reject
  const rejectInspectionChecksheet = useCallback(
    async (
      recordId,
      rejectedByRole = 'Engineer',
      remarks = '',
      actor = null,
      observationsMap = null,
      revisions = null
    ) => {
      const isAux = isAuxiliaryRecordId(recordId);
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
      const payload = isAux
        ? {
            rejection_reason: trimmedRemarks,
            remarks: trimmedRemarks,
            observations: serializedObsRows.map((row) => ({
              row_no: row.row,
              obs_date: row.obs_date || null,
              cp_no: row.cp_no || null,
              observation_and_actions: row.observation_and_action || '',
            })),
            ...(isAdminReject ? { revisions_data: serializedRevRows } : {}),
          }
        : {
            rejection_reason: trimmedRemarks,
            remarks: trimmedRemarks,
            observations_data: serializedObsRows,
            ...(isAdminReject
              ? {
                  admin_remarks: trimmedRemarks,
                  approved_by: actorName,
                  revisions: serializedRevRows,
                }
              : { engineer_remarks: trimmedRemarks }),
          };
      const res = isAux
        ? await inspectionApiService.rejectAuxiliaryPmChecksheet(recordId, payload)
        : await inspectionApiService.rejectInspectionChecksheet(recordId, payload);
      if (res.inspection) upsertLocalInspection(res.inspection);
      const freshDetail = await (isAux
        ? inspectionApiService.fetchAuxiliaryPmById(recordId)
        : inspectionApiService.fetchInspectionById(recordId)
      ).catch(() => null);
      await refreshInspections();
      if (freshDetail) upsertLocalInspection(freshDetail);
      return freshDetail || res.inspection;
    },
    [isAuxiliaryRecordId, upsertLocalInspection, refreshInspections]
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
