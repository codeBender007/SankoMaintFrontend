import { createContext, useContext, useState, useEffect } from 'react';
import {
  initialBreakdownRecords,
  calculateDowntimeMinutes,
} from '../features/breakdowns/breakdownData';
import { initialRcaReports } from '../features/breakdowns/rcaData';
import {
  loadTempBreakdowns,
  saveTempBreakdowns,
} from '../features/breakdowns/breakdownService';

const BreakdownContext = createContext(null);

const getNextSequenceNumber = (items, idField, fallbackBase = 0) => {
  let maxNum = fallbackBase;
  for (const item of items) {
    const idValue = item?.[idField];
    if (typeof idValue === 'string') {
      const match = idValue.match(/(\d+)$/);
      if (match) {
        const parsed = parseInt(match[1], 10);
        if (!Number.isNaN(parsed) && parsed > maxNum) {
          maxNum = parsed;
        }
      }
    }
  }
  return maxNum + 1;
};

const formatNowTimestamp = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
};

const formatTodayDate = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const normalizeBreakdownRecord = (raw) => {
  const id = raw.id || raw.breakdownId || '';
  const date = raw.date || raw.breakdownDate || formatTodayDate();
  const startTime =
    raw.startTime ||
    raw.breakdownStartTime ||
    (raw.time ? `${date}T${raw.time}` : `${date}T00:00`);
  const time =
    raw.time ||
    (String(startTime).includes('T')
      ? String(startTime).split('T')[1].slice(0, 5)
      : '00:00');
  const machineNameNo =
    raw.machineNameNo ||
    (raw.machineId && raw.machineName
      ? `${raw.machineId} — ${raw.machineName}`
      : raw.machineName || raw.machineId || '');

  return {
    ...raw,
    id,
    breakdownId: id,
    machineNameNo,
    date,
    time,
    startTime,
    breakdownDate: date,
    breakdownStartTime: startTime,
    problemDescription: raw.problemDescription || '',
    complainBy: raw.complainBy || raw.reportedBy || '',
    attendedBy: raw.attendedBy || raw.assignedEngineer || '',
    correctiveAction: raw.correctiveAction || '',
    handoverDateTime: raw.handoverDateTime || raw.actualRepairCompletionTime || '',
    productionInchargeSig: raw.productionInchargeSig || '',
    maintenanceInchargeSig: raw.maintenanceInchargeSig || '',
    category: raw.category === 'Major' ? 'Major' : 'Minor',
    status: raw.status || 'Pending Engineer Update',
    rca: raw.rca || null,
  };
};

// Shared React state for Breakdown Management and RCA Management
// TODO: Replace with backend API once endpoints are ready
export const BreakdownProvider = ({ children }) => {
  const [initialState] = useState(() => {
    const loaded = loadTempBreakdowns({
      breakdowns: initialBreakdownRecords,
      rcaReports: initialRcaReports,
    });
    return {
      breakdowns: loaded.breakdowns.map(normalizeBreakdownRecord),
      rcaReports: loaded.rcaReports,
    };
  });
  const [breakdowns, setBreakdowns] = useState(initialState.breakdowns);
  const [rcaReports, setRcaReports] = useState(initialState.rcaReports);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    saveTempBreakdowns({ breakdowns, rcaReports });
  }, [breakdowns, rcaReports]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const addBreakdown = (newBreakdown) => {
    setBreakdowns((prev) => [normalizeBreakdownRecord(newBreakdown), ...prev]);
  };

  const updateBreakdown = (breakdownId, updates) => {
    setBreakdowns((prev) =>
      prev.map((b) =>
        b.breakdownId === breakdownId || b.id === breakdownId
          ? normalizeBreakdownRecord({ ...b, ...updates })
          : b
      )
    );
  };

  const deleteBreakdown = (breakdownId) => {
    setBreakdowns((prev) =>
      prev.filter((b) => b.breakdownId !== breakdownId && b.id !== breakdownId)
    );
    setRcaReports((prev) => prev.filter((r) => r.breakdownId !== breakdownId));
  };

  // Save RCA as Draft or Submit for Admin Review
  const saveRcaReport = (reportData, mode = 'Draft') => {
    const isSubmit = mode === 'Submit';
    const nextStatus = isSubmit ? 'Pending Admin Review' : 'Draft';
    const submissionDate = isSubmit
      ? reportData.submissionDate || formatTodayDate()
      : reportData.submissionDate || '';

    const normalizedReport = {
      ...reportData,
      status: nextStatus,
      submissionDate,
      targetDate: reportData.targetCompletionDate || reportData.targetDate || '',
    };

    setRcaReports((prev) => {
      const exists = prev.some((r) => r.breakdownId === normalizedReport.breakdownId);
      if (exists) {
        return prev.map((r) =>
          r.breakdownId === normalizedReport.breakdownId ? normalizedReport : r
        );
      }
      return [normalizedReport, ...prev];
    });

    // Keep parent breakdown status synchronized (never altering actualRepairCompletionTime)
    setBreakdowns((prev) =>
      prev.map((b) =>
        b.breakdownId === normalizedReport.breakdownId
          ? {
              ...b,
              status: isSubmit ? 'Pending Admin Approval' : 'Pending RCA',
              rca: {
                rootCause: normalizedReport.finalRootCause,
                whyHappened: normalizedReport.why4 || normalizedReport.why1,
                correctiveAction: normalizedReport.permanentCountermeasure,
                preventiveAction: normalizedReport.preventionPlan,
                responsiblePerson: normalizedReport.responsiblePerson,
                rcaDate: submissionDate || formatTodayDate(),
                engineerRemarks: normalizedReport.engineerRemarks,
              },
            }
          : b
      )
    );

    return normalizedReport;
  };

  // Admin: Approve & Close RCA (only allowed for submitted RCAs in Pending Admin Review)
  const approveAndCloseRca = (rcaId, adminRemarks = '', adminName = 'Admin') => {
    const targetReport = rcaReports.find((r) => r.rcaId === rcaId);
    if (!targetReport || targetReport.status !== 'Pending Admin Review') {
      return false;
    }

    const targetBreakdown = breakdowns.find(
      (b) => b.breakdownId === targetReport.breakdownId
    );
    if (!targetBreakdown) {
      return false;
    }

    const closedAt = formatNowTimestamp();
    const finalAdminRemarks =
      (adminRemarks || '').trim() ||
      'Root cause analysis and corrective/preventive actions verified. Formally closed by Admin.';

    setRcaReports((prev) =>
      prev.map((r) =>
        r.rcaId === rcaId
          ? {
              ...r,
              status: 'Closed',
              adminRemarks: finalAdminRemarks,
              closedBy: adminName,
              closedAt,
            }
          : r
      )
    );

    setBreakdowns((prev) =>
      prev.map((b) =>
        b.breakdownId === targetReport.breakdownId
          ? {
              ...b,
              status: 'Closed',
              actualRepairCompletionTime: closedAt,
              adminRemarks: finalAdminRemarks,
              closedBy: adminName,
              closedAt,
            }
          : b
      )
    );

    return true;
  };

  // Helper: breakdowns eligible for RCA (downtime strictly > 30 minutes)
  const rcaEligibleBreakdowns = breakdowns.filter((b) => {
    const isFrozen = b.status === 'Closed' || b.status === 'Resolved';
    const frozenEnd =
      b.status === 'Resolved'
        ? b.handoverDateTime || b.actualRepairCompletionTime
        : b.closedAt || b.handoverDateTime || b.actualRepairCompletionTime;
    const mins = calculateDowntimeMinutes(
      b.startTime || b.breakdownStartTime,
      isFrozen ? frozenEnd : null,
      isFrozen ? null : nowMs
    );
    return mins !== null && mins > 30;
  });

  const getRcaByBreakdownId = (breakdownId) =>
    rcaReports.find((r) => r.breakdownId === breakdownId) || null;

  const getNextBreakdownId = () =>
    `BD-2026-${String(getNextSequenceNumber(breakdowns, 'breakdownId', 44)).padStart(3, '0')}`;

  const getNextRcaId = () =>
    `RCA-2026-${String(getNextSequenceNumber(rcaReports, 'rcaId', 0)).padStart(3, '0')}`;

  return (
    <BreakdownContext.Provider
      value={{
        breakdowns,
        rcaReports,
        rcaEligibleBreakdowns,
        nowMs,
        addBreakdown,
        updateBreakdown,
        deleteBreakdown,
        saveRcaReport,
        approveAndCloseRca,
        getRcaByBreakdownId,
        getNextBreakdownId,
        getNextRcaId,
      }}
    >
      {children}
    </BreakdownContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useBreakdowns = () => {
  const context = useContext(BreakdownContext);
  if (!context) {
    throw new Error('useBreakdowns must be used within a BreakdownProvider');
  }
  return context;
};
