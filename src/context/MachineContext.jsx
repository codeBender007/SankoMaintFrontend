import { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { machineService } from '../features/machines/machineService';
import { useAuth } from './AuthContext';
import {
  checksheetService,
  formatDisplayTimestamp,
} from '../features/machines/checksheetService';
import {
  inspectionScheduleService,
  findDuplicateActiveSchedule,
  generateInspectionTasks,
  formatNowTimestamp,
} from '../features/machines/inspectionScheduleService';

const MachineContext = createContext(null);

export const MachineProvider = ({ children }) => {
  const { isAuthenticated, hasPermission } = useAuth();
  const canViewMachines = hasPermission('machines.view_status');

  const [machines, setMachines] = useState([]);
  const [machineFilterOptions, setMachineFilterOptions] = useState({
    main_machines: [],
    categories: [],
    makes: [],
  });
  const [isMachinesLoading, setIsMachinesLoading] = useState(false);
  const [machinesError, setMachinesError] = useState('');

  const [machineChecksheets, setMachineChecksheets] = useState(() =>
    checksheetService.getAll()
  );
  const [inspectionSchedules, setInspectionSchedules] = useState(() =>
    inspectionScheduleService.getAll()
  );

  const refreshMachines = useCallback(async (params = {}) => {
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
  }, [isAuthenticated, canViewMachines]);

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
    checksheetService.saveAll(machineChecksheets);
  }, [machineChecksheets]);

  useEffect(() => {
    inspectionScheduleService.saveAll(inspectionSchedules);
  }, [inspectionSchedules]);

  // Deterministically derived inspection tasks from active schedules + persisted checksheets
  const inspectionTasks = useMemo(
    () => generateInspectionTasks(inspectionSchedules, machineChecksheets),
    [inspectionSchedules, machineChecksheets]
  );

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

  // Admin / Engineer: create a new machine inspection schedule
  const addInspectionSchedule = (schedulePayload, actor) => {
    const duplicate = findDuplicateActiveSchedule(
      inspectionSchedules,
      schedulePayload
    );
    if (duplicate) {
      return {
        ok: false,
        error: `An active ${duplicate.frequency} schedule (${duplicate.scheduleId}) already exists for ${duplicate.machineId} and ${duplicate.technicianName} during this period.`,
      };
    }

    const nowTs = formatNowTimestamp();
    const newSchedule = {
      ...schedulePayload,
      scheduleId: inspectionScheduleService.generateNextScheduleId(
        inspectionSchedules
      ),
      isActive: schedulePayload.isActive !== false,
      createdBy: actor?.name || 'Admin',
      createdAt: nowTs,
      updatedAt: nowTs,
    };

    setInspectionSchedules((prev) => [newSchedule, ...prev]);
    return { ok: true, schedule: newSchedule };
  };

  // Admin / Engineer: edit an existing machine inspection schedule
  const updateInspectionSchedule = (scheduleId, updates) => {
    const existing = inspectionSchedules.find((s) => s.scheduleId === scheduleId);
    if (!existing) {
      return { ok: false, error: 'Inspection schedule not found.' };
    }

    const merged = {
      ...existing,
      ...updates,
      scheduleId: existing.scheduleId,
      updatedAt: formatNowTimestamp(),
    };

    const duplicate = findDuplicateActiveSchedule(
      inspectionSchedules,
      merged,
      scheduleId
    );
    if (duplicate) {
      return {
        ok: false,
        error: `An active ${duplicate.frequency} schedule (${duplicate.scheduleId}) already exists for ${duplicate.machineId} and ${duplicate.technicianName} during this period.`,
      };
    }

    setInspectionSchedules((prev) =>
      prev.map((s) => (s.scheduleId === scheduleId ? merged : s))
    );
    return { ok: true, schedule: merged };
  };

  // Admin / Engineer: activate or deactivate a schedule
  const toggleInspectionScheduleStatus = (scheduleId) => {
    const existing = inspectionSchedules.find((s) => s.scheduleId === scheduleId);
    if (!existing) return { ok: false, error: 'Inspection schedule not found.' };

    const nextActive = !existing.isActive;
    if (nextActive) {
      const duplicate = findDuplicateActiveSchedule(
        inspectionSchedules,
        { ...existing, isActive: true },
        scheduleId
      );
      if (duplicate) {
        return {
          ok: false,
          error: `Cannot activate: active schedule ${duplicate.scheduleId} already covers the same machine, technician, frequency, and period.`,
        };
      }
    }

    const updated = {
      ...existing,
      isActive: nextActive,
      updatedAt: formatNowTimestamp(),
    };
    setInspectionSchedules((prev) =>
      prev.map((s) => (s.scheduleId === scheduleId ? updated : s))
    );
    return { ok: true, schedule: updated };
  };

  // Technician: save checksheet as Draft (never marks a scheduled task Completed)
  const saveChecksheetDraft = (draftPayload, actor) => {
    let savedRecord = null;
    setMachineChecksheets((prev) => {
      const existingIdx = draftPayload.recordId
        ? prev.findIndex((r) => r.recordId === draftPayload.recordId)
        : draftPayload.taskId
          ? prev.findIndex((r) => r.taskId === draftPayload.taskId)
          : -1;

      if (existingIdx >= 0) {
        const existing = prev[existingIdx];
        if (existing.status !== 'Draft' && existing.status !== 'Rework Required') {
          return prev;
        }
        savedRecord = {
          ...existing,
          ...draftPayload,
          recordId: existing.recordId,
          status: existing.status,
          submittedBy: existing.submittedBy || actor?.name || 'Technician',
          submittedByCode: existing.submittedByCode || actor?.employeeCode || '',
        };
        return prev.map((r, idx) => (idx === existingIdx ? savedRecord : r));
      }

      const recordId = checksheetService.generateNextRecordId(prev);
      savedRecord = {
        ...draftPayload,
        recordId,
        status: 'Draft',
        submittedBy: actor?.name || 'Technician',
        submittedByCode: actor?.employeeCode || '',
      };
      return [savedRecord, ...prev];
    });
    return savedRecord;
  };

  // Technician: submit checksheet (Draft -> Submitted; identical workflow for Pass and Fail)
  const submitMachineChecksheet = (payload, actor) => {
    let submittedRecord = null;
    const nowDisplay = formatDisplayTimestamp();

    setMachineChecksheets((prev) => {
      const existingIdx = payload.recordId
        ? prev.findIndex((r) => r.recordId === payload.recordId)
        : payload.taskId
          ? prev.findIndex((r) => r.taskId === payload.taskId)
          : -1;

      if (existingIdx >= 0) {
        const existing = prev[existingIdx];
        if (existing.status !== 'Draft' && existing.status !== 'Rework Required') {
          return prev;
        }
        submittedRecord = {
          ...existing,
          ...payload,
          recordId: existing.recordId,
          status: 'Submitted',
          submittedBy: actor?.name || existing.submittedBy || 'Technician',
          submittedByCode: actor?.employeeCode || existing.submittedByCode || '',
          submittedAt: nowDisplay,
        };
        return prev.map((r, idx) => (idx === existingIdx ? submittedRecord : r));
      }

      const recordId = checksheetService.generateNextRecordId(prev);
      submittedRecord = {
        ...payload,
        recordId,
        status: 'Submitted',
        submittedBy: actor?.name || 'Technician',
        submittedByCode: actor?.employeeCode || '',
        submittedAt: nowDisplay,
      };
      return [submittedRecord, ...prev];
    });

    return submittedRecord;
  };

  // Engineer: review and approve checksheet (Submitted -> Engineer Approved)
  const engineerApproveChecksheet = (recordId, engineerRemarks, actor) => {
    const nowDisplay = formatDisplayTimestamp();
    setMachineChecksheets((prev) =>
      prev.map((rec) => {
        if (rec.recordId !== recordId || rec.status !== 'Submitted') {
          return rec;
        }
        return {
          ...rec,
          status: 'Engineer Approved',
          reviewedBy: actor?.name || 'Engineer',
          reviewedAt: nowDisplay,
          engineerRemarks: (engineerRemarks || '').trim(),
          engineerDecision: 'Accepted',
        };
      })
    );
  };

  // Engineer: request corrective action / rework (Submitted -> Rework Required)
  const engineerRequestRework = (recordId, engineerRemarks, actor) => {
    const nowDisplay = formatDisplayTimestamp();
    setMachineChecksheets((prev) =>
      prev.map((rec) => {
        if (rec.recordId !== recordId || rec.status !== 'Submitted') {
          return rec;
        }
        return {
          ...rec,
          status: 'Rework Required',
          reviewedBy: actor?.name || 'Engineer',
          reviewedAt: nowDisplay,
          engineerRemarks: (engineerRemarks || '').trim(),
          engineerDecision: 'Rework Required',
        };
      })
    );
  };

  // Admin: final approve and close checksheet (Engineer Approved -> Closed)
  const adminApproveChecksheet = (recordId, adminRemarks, actor) => {
    const nowDisplay = formatDisplayTimestamp();
    setMachineChecksheets((prev) =>
      prev.map((rec) => {
        if (rec.recordId !== recordId || rec.status !== 'Engineer Approved') {
          return rec;
        }
        return {
          ...rec,
          status: 'Closed',
          approvedBy: actor?.name || 'Admin',
          approvedAt: nowDisplay,
          adminRemarks: (adminRemarks || '').trim(),
        };
      })
    );
  };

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
        addInspectionSchedule,
        updateInspectionSchedule,
        toggleInspectionScheduleStatus,
        saveChecksheetDraft,
        submitMachineChecksheet,
        engineerApproveChecksheet,
        engineerRequestRework,
        adminApproveChecksheet,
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
