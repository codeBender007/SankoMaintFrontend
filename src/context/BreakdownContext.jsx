import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import { useAuth } from './AuthContext';
import { calculateDowntimeMinutes } from '../features/breakdowns/breakdownData';
import {
  breakdownService,
  extractBreakdownApiError,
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

export const BreakdownProvider = ({ children }) => {
  const { isAuthenticated, hasPermission } = useAuth();
  const canViewBreakdowns = hasPermission('breakdowns.view');

  const [breakdowns, setBreakdowns] = useState([]);
  const [rcaReports, setRcaReports] = useState([]);
  const [isBreakdownsLoading, setIsBreakdownsLoading] = useState(false);
  const [breakdownsError, setBreakdownsError] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  const upsertLocalBreakdown = useCallback((item) => {
    if (!item) return;
    setBreakdowns((prev) => {
      const exists = prev.some(
        (b) => b.breakdownId === item.breakdownId || b.id === item.id
      );
      if (exists) {
        return prev.map((b) =>
          b.breakdownId === item.breakdownId || b.id === item.id ? item : b
        );
      }
      return [item, ...prev];
    });
  }, []);

  const refreshBreakdowns = useCallback(
    async (params = {}) => {
      if (!isAuthenticated || !canViewBreakdowns) {
        setBreakdowns([]);
        setBreakdownsError('');
        setIsBreakdownsLoading(false);
        return [];
      }

      setIsBreakdownsLoading(true);
      setBreakdownsError('');
      try {
        const result = await breakdownService.fetchBreakdowns(params);
        setBreakdowns(result.breakdowns);
        return result.breakdowns;
      } catch (err) {
        const msg = extractBreakdownApiError(
          err,
          'Unable to load breakdowns from server.'
        );
        setBreakdownsError(msg);
        return [];
      } finally {
        setIsBreakdownsLoading(false);
      }
    },
    [isAuthenticated, canViewBreakdowns]
  );

  useEffect(() => {
    if (!isAuthenticated || !canViewBreakdowns) {
      return undefined;
    }

    let isMounted = true;

    const loadBreakdowns = async () => {
      setIsBreakdownsLoading(true);
      setBreakdownsError('');
      try {
        const result = await breakdownService.fetchBreakdowns();
        if (isMounted) {
          setBreakdowns(result.breakdowns);
        }
      } catch (err) {
        if (isMounted) {
          setBreakdownsError(
            extractBreakdownApiError(
              err,
              'Unable to load breakdowns from server.'
            )
          );
        }
      } finally {
        if (isMounted) {
          setIsBreakdownsLoading(false);
        }
      }
    };

    loadBreakdowns();

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, canViewBreakdowns]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const fetchBreakdownById = useCallback(
    async (breakdownIdentifier) => {
      const fetched = await breakdownService.fetchBreakdownById(
        breakdownIdentifier
      );
      upsertLocalBreakdown(fetched);
      return fetched;
    },
    [upsertLocalBreakdown]
  );

  const createBreakdown = useCallback(
    async (payload) => {
      const result = await breakdownService.createBreakdown(payload);
      if (result.breakdown) {
        upsertLocalBreakdown(result.breakdown);
      }
      await refreshBreakdowns();
      return result;
    },
    [upsertLocalBreakdown, refreshBreakdowns]
  );

  const resolveBreakdown = useCallback(
    async (breakdownIdentifier, payload) => {
      const result = await breakdownService.resolveBreakdown(
        breakdownIdentifier,
        payload
      );
      if (result.breakdown) {
        upsertLocalBreakdown(result.breakdown);
      }
      await refreshBreakdowns();
      return result;
    },
    [upsertLocalBreakdown, refreshBreakdowns]
  );

  const closeBreakdown = useCallback(
    async (breakdownIdentifier, payload = {}) => {
      const result = await breakdownService.closeBreakdown(
        breakdownIdentifier,
        payload
      );
      if (result.breakdown) {
        upsertLocalBreakdown(result.breakdown);
      }
      await refreshBreakdowns();
      return result;
    },
    [upsertLocalBreakdown, refreshBreakdowns]
  );

  const updateBreakdown = useCallback(
    async (breakdownIdentifier, payload) => {
      const result = await breakdownService.updateBreakdown(
        breakdownIdentifier,
        payload
      );
      if (result.breakdown) {
        upsertLocalBreakdown(result.breakdown);
      }
      await refreshBreakdowns();
      return result;
    },
    [upsertLocalBreakdown, refreshBreakdowns]
  );

  const deleteBreakdown = useCallback(
    async (breakdownIdentifier) => {
      const result = await breakdownService.deleteBreakdown(breakdownIdentifier);
      setBreakdowns((prev) =>
        prev.filter(
          (b) =>
            b.breakdownId !== breakdownIdentifier &&
            b.id !== breakdownIdentifier &&
            String(b.breakdown_id) !== String(breakdownIdentifier)
        )
      );
      setRcaReports((prev) =>
        prev.filter((r) => r.breakdownId !== breakdownIdentifier)
      );
      await refreshBreakdowns();
      return result;
    },
    [refreshBreakdowns]
  );

  // Save RCA as Draft or Submit for Admin Review (frontend RCA sheet state synced with breakdown)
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
      const exists = prev.some(
        (r) => r.breakdownId === normalizedReport.breakdownId
      );
      if (exists) {
        return prev.map((r) =>
          r.breakdownId === normalizedReport.breakdownId ? normalizedReport : r
        );
      }
      return [normalizedReport, ...prev];
    });

    // Keep parent breakdown RCA summary synchronized in React state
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

  // Admin: Approve RCA & close the underlying breakdown via PATCH /api/breakdowns/{id}/close
  const approveAndCloseRca = async (
    rcaId,
    adminRemarks = '',
    adminName = 'Admin'
  ) => {
    const targetReport = rcaReports.find((r) => r.rcaId === rcaId);
    if (!targetReport || targetReport.status !== 'Pending Admin Review') {
      return false;
    }

    const finalAdminRemarks =
      (adminRemarks || '').trim() ||
      'Root cause analysis and corrective/preventive actions verified. Formally closed by Admin.';

    const result = await closeBreakdown(targetReport.breakdownId, {
      adminRemarks: finalAdminRemarks,
    });

    const closedAt = result?.breakdown?.closedAt || formatNowTimestamp();

    setRcaReports((prev) =>
      prev.map((r) =>
        r.rcaId === rcaId
          ? {
              ...r,
              status: 'Closed',
              adminRemarks: finalAdminRemarks,
              closedBy: result?.breakdown?.closedBy || adminName,
              closedAt,
            }
          : r
      )
    );

    return true;
  };

  const visibleBreakdowns = isAuthenticated && canViewBreakdowns ? breakdowns : [];

  // Helper: breakdowns eligible for RCA (> 30 minutes / Major, not yet Closed/Resolved)
  const rcaEligibleBreakdowns = visibleBreakdowns.filter((b) => {
    if (b.status === 'Closed' || b.status === 'Resolved') return false;
    if (b.requiresRca || b.category === 'Major') return true;
    const mins = calculateDowntimeMinutes(
      b.startTime || b.breakdownStartTime,
      null,
      nowMs
    );
    return mins !== null && mins > 30;
  });

  const getRcaByBreakdownId = (breakdownId) =>
    rcaReports.find((r) => r.breakdownId === breakdownId) || null;

  const getNextBreakdownId = () =>
    `BD-2026-${String(getNextSequenceNumber(visibleBreakdowns, 'breakdownId', 0)).padStart(3, '0')}`;

  const getNextRcaId = () =>
    `RCA-2026-${String(getNextSequenceNumber(rcaReports, 'rcaId', 0)).padStart(3, '0')}`;

  return (
    <BreakdownContext.Provider
      value={{
        breakdowns: visibleBreakdowns,
        rcaReports,
        rcaEligibleBreakdowns,
        isBreakdownsLoading,
        breakdownsError: isAuthenticated && canViewBreakdowns ? breakdownsError : '',
        nowMs,
        refreshBreakdowns,
        fetchBreakdownById,
        createBreakdown,
        resolveBreakdown,
        closeBreakdown,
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
