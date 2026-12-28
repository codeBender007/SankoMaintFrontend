import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import { useAuth } from './AuthContext';
import { calculateDowntimeMinutes } from '../features/maintenance/breakdowns/breakdownData';
import {
  breakdownService,
  extractBreakdownApiError,
} from '../features/maintenance/breakdowns/breakdownService';
import {
  rcaService,
  buildRcaApiPayload,
  extractRcaApiError,
} from '../features/maintenance/breakdowns/rcaService';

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
  const [isRcaLoading, setIsRcaLoading] = useState(false);
  const [rcaError, setRcaError] = useState('');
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

  const upsertLocalRca = useCallback((item) => {
    if (!item) return;
    setRcaReports((prev) => {
      const exists = prev.some(
        (r) =>
          (item.rca_id != null && r.rca_id === item.rca_id) ||
          (item.rcaId && r.rcaId === item.rcaId) ||
          (item.breakdownId && r.breakdownId === item.breakdownId)
      );
      if (exists) {
        return prev.map((r) =>
          (item.rca_id != null && r.rca_id === item.rca_id) ||
            (item.rcaId && r.rcaId === item.rcaId) ||
            (item.breakdownId && r.breakdownId === item.breakdownId)
            ? item
            : r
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

  const refreshRcaReports = useCallback(
    async (params = {}) => {
      if (!isAuthenticated || !canViewBreakdowns) {
        setRcaReports([]);
        setRcaError('');
        setIsRcaLoading(false);
        return [];
      }

      setIsRcaLoading(true);
      setRcaError('');
      try {
        const result = await rcaService.fetchRcaList(params);
        setRcaReports(result.rcaList);
        return result.rcaList;
      } catch (err) {
        const msg = extractRcaApiError(
          err,
          'Unable to load RCA sheets from server.'
        );
        setRcaError(msg);
        return [];
      } finally {
        setIsRcaLoading(false);
      }
    },
    [isAuthenticated, canViewBreakdowns]
  );

  useEffect(() => {
    if (!isAuthenticated || !canViewBreakdowns) {
      return undefined;
    }

    let isMounted = true;

    const loadInitialData = async () => {
      setIsBreakdownsLoading(true);
      setIsRcaLoading(true);
      setBreakdownsError('');
      setRcaError('');

      const [bdRes, rcaRes] = await Promise.allSettled([
        breakdownService.fetchBreakdowns(),
        rcaService.fetchRcaList(),
      ]);

      if (!isMounted) return;

      if (bdRes.status === 'fulfilled') {
        setBreakdowns(bdRes.value.breakdowns);
      } else {
        setBreakdownsError(
          extractBreakdownApiError(
            bdRes.reason,
            'Unable to load breakdowns from server.'
          )
        );
      }

      if (rcaRes.status === 'fulfilled') {
        setRcaReports(rcaRes.value.rcaList);
      } else {
        setRcaError(
          extractRcaApiError(
            rcaRes.reason,
            'Unable to load RCA sheets from server.'
          )
        );
      }

      setIsBreakdownsLoading(false);
      setIsRcaLoading(false);
    };

    loadInitialData();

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
      try {
        const fresh = await breakdownService.fetchBreakdownById(
          result.breakdown?.breakdownId || breakdownIdentifier
        );
        if (fresh) {
          upsertLocalBreakdown(fresh);
          result.breakdown = fresh;
        }
      } catch {
        // Fallback to list refresh below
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
      try {
        const fresh = await breakdownService.fetchBreakdownById(
          result.breakdown?.breakdownId || breakdownIdentifier
        );
        if (fresh) {
          upsertLocalBreakdown(fresh);
          result.breakdown = fresh;
        }
      } catch {
        // Fallback to list refresh below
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
      try {
        const fresh = await breakdownService.fetchBreakdownById(
          result.breakdown?.breakdownId || breakdownIdentifier
        );
        if (fresh) {
          upsertLocalBreakdown(fresh);
          result.breakdown = fresh;
        }
      } catch {
        // Fallback to list refresh below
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
      await Promise.all([refreshBreakdowns(), refreshRcaReports()]);
      return result;
    },
    [refreshBreakdowns, refreshRcaReports]
  );

  // GET /api/rca/{rca_identifier}
  const fetchRcaById = useCallback(
    async (rcaIdentifier) => {
      const fetched = await rcaService.fetchRcaById(rcaIdentifier);
      if (fetched) {
        upsertLocalRca(fetched);
      }
      return fetched;
    },
    [upsertLocalRca]
  );

  // GET /api/rca/by-breakdown/{breakdown_identifier}
  const fetchRcaByBreakdown = useCallback(
    async (breakdownIdentifier) => {
      const fetched = await rcaService.fetchRcaByBreakdown(breakdownIdentifier);
      if (fetched) {
        upsertLocalRca(fetched);
      }
      return fetched;
    },
    [upsertLocalRca]
  );

  // Create (POST /api/rca) or Update (PUT /api/rca/{rca_identifier}) Problem Analysis Sheet
  const saveRcaReport = useCallback(
    async ({ breakdownId, sheet, mode = 'Submit', existingRcaId = null, preparedByName = '' }) => {
      const payload = buildRcaApiPayload({
        breakdownId,
        sheet,
        mode,
        preparedByName,
      });

      const result = existingRcaId
        ? await rcaService.updateRca(existingRcaId, payload)
        : await rcaService.createRca(payload);

      if (result.rca) {
        upsertLocalRca(result.rca);
      }
      await Promise.all([refreshRcaReports(), refreshBreakdowns()]);
      return result;
    },
    [upsertLocalRca, refreshRcaReports, refreshBreakdowns]
  );

  // POST /api/rca/{rca_identifier}/upload-image
  const uploadRcaImage = useCallback(
    async (rcaIdentifier, file) => {
      const result = await rcaService.uploadRcaImage(rcaIdentifier, file);
      let latestRca = result.rca || null;
      if (latestRca) {
        upsertLocalRca(latestRca);
      }

      // Re-fetch authoritative RCA detail from backend (GET /api/rca/{rca_identifier})
      try {
        const refetched = await rcaService.fetchRcaById(
          latestRca?.rcaId || rcaIdentifier
        );
        if (refetched) {
          latestRca = refetched;
          upsertLocalRca(refetched);
        }
      } catch {
        // Keep upload response state if detail re-fetch fails transiently
      }

      await refreshRcaReports();
      return {
        ...result,
        rca: latestRca,
        problemImageUrl:
          latestRca?.problemImageUrl || result.problemImageUrl || null,
      };
    },
    [upsertLocalRca, refreshRcaReports]
  );

  // PATCH /api/rca/{rca_identifier}/verify
  const verifyRca = useCallback(
    async (rcaIdentifier, payload = {}) => {
      const result = await rcaService.verifyRca(rcaIdentifier, payload);
      if (result.rca) {
        upsertLocalRca(result.rca);
      }
      await refreshRcaReports();
      return result;
    },
    [upsertLocalRca, refreshRcaReports]
  );

  // PATCH /api/rca/{rca_identifier}/close (closes RCA + linked Major breakdown atomically on backend)
  const approveAndCloseRca = useCallback(
    async (rcaIdentifier, { adminRemarks = '', verifiedByName, approvedByName } = {}) => {
      const finalAdminRemarks =
        (adminRemarks || '').trim() ||
        'Root cause analysis and corrective/preventive actions verified. Approved by Admin.';

      const payload = {
        admin_remarks: finalAdminRemarks,
      };
      if (verifiedByName && String(verifiedByName).trim()) {
        payload.verified_by_name = String(verifiedByName).trim();
      }
      if (approvedByName && String(approvedByName).trim()) {
        payload.approved_by_name = String(approvedByName).trim();
      }

      const result = await rcaService.closeRca(rcaIdentifier, payload);
      if (result.rca) {
        upsertLocalRca(result.rca);
      }
      await Promise.all([refreshRcaReports(), refreshBreakdowns()]);
      return result;
    },
    [upsertLocalRca, refreshRcaReports, refreshBreakdowns]
  );

  // PATCH /api/rca/{rca_identifier}/reject
  const rejectRca = useCallback(
    async (
      rcaIdentifier,
      { adminRemarks = '', verifiedByName, approvedByName } = {}
    ) => {
      const payload = {
        status: 'REJECTED',
        admin_remarks: (adminRemarks || '').trim() || 'Rejected by Admin.',
      };
      if (verifiedByName && String(verifiedByName).trim()) {
        payload.verified_by_name = String(verifiedByName).trim();
      }
      if (approvedByName && String(approvedByName).trim()) {
        payload.approved_by_name = String(approvedByName).trim();
      }
      const result = await rcaService.rejectRca(rcaIdentifier, payload);
      if (result.rca) {
        upsertLocalRca(result.rca);
      }
      await Promise.all([refreshRcaReports(), refreshBreakdowns()]);
      return result;
    },
    [upsertLocalRca, refreshRcaReports, refreshBreakdowns]
  );

  // DELETE /api/rca/{rca_identifier}
  const deleteRca = useCallback(
    async (rcaIdentifier) => {
      const result = await rcaService.deleteRca(rcaIdentifier);
      setRcaReports((prev) =>
        prev.filter(
          (r) =>
            String(r.rcaId) !== String(rcaIdentifier) &&
            String(r.rca_id) !== String(rcaIdentifier) &&
            String(r.rca_code) !== String(rcaIdentifier)
        )
      );
      await Promise.all([refreshRcaReports(), refreshBreakdowns()]);
      return result;
    },
    [refreshRcaReports, refreshBreakdowns]
  );

  const mergeBreakdownWithRca = (b, rcaList) => {
    const linked = rcaList.find(
      (r) =>
        r.breakdownId === b.breakdownId ||
        (b.breakdown_id != null && r.breakdown_id === b.breakdown_id)
    );
    if (!linked) return b;

    const rcaSummary = {
      rootCause: linked.finalRootCause,
      whyHappened: linked.why4 || linked.why1,
      correctiveAction: linked.permanentCountermeasure,
      preventiveAction: linked.preventionPlan,
      responsiblePerson: linked.responsiblePerson,
      rcaDate: linked.submissionDate || formatTodayDate(),
      engineerRemarks: linked.engineerRemarks || '',
    };

    if (b.status === 'Closed') {
      return {
        ...b,
        adminRemarks: b.adminRemarks || linked.adminRemarks || '',
        closedBy: b.closedBy || linked.closedBy || '',
        closedAt: b.closedAt || linked.closedAt || '',
        rca: rcaSummary,
      };
    }

    if (linked.status === 'Closed') {
      return {
        ...b,
        status:
          b.status === 'Pending Engineer Update'
            ? b.status
            : 'Pending Prod Eng Sign-off',
        adminRemarks: b.adminRemarks || linked.adminRemarks || '',
        rca: rcaSummary,
      };
    }

    if (b.status === 'Pending Engineer Update') {
      return {
        ...b,
        rca: rcaSummary,
      };
    }

    if (linked.status === 'Pending Admin Review') {
      return {
        ...b,
        status: 'Pending Admin Approval',
        rca: rcaSummary,
      };
    }

    if (linked.status === 'Draft' || linked.status === 'Rejected') {
      return {
        ...b,
        adminRemarks: linked.adminRemarks || b.adminRemarks || '',
        status: 'Pending RCA',
        rca: rcaSummary,
      };
    }

    return { ...b, rca: rcaSummary };
  };

  const visibleRcaReports = useMemo(
    () => (isAuthenticated && canViewBreakdowns ? rcaReports : []),
    [isAuthenticated, canViewBreakdowns, rcaReports]
  );

  const visibleBreakdowns =
    isAuthenticated && canViewBreakdowns
      ? breakdowns.map((b) => mergeBreakdownWithRca(b, visibleRcaReports))
      : [];

  // Helper: breakdowns eligible for RCA (strictly requires Handover Time recorded and (handover - startTime) > 30 mins)
  const rcaEligibleBreakdowns = visibleBreakdowns.filter((b) => {
    if (b.status === 'Closed' || b.status === 'Resolved') return false;
    const handoverEnd =
      b.handoverDateTime ||
      b.handover_at ||
      b.machineHandoverTime ||
      b.resolved_at ||
      null;
    if (!handoverEnd) return false;
    const handoverMins = calculateDowntimeMinutes(
      b.startTime || b.breakdownStartTime,
      handoverEnd,
      null
    );
    if (handoverMins !== null) {
      return handoverMins > 30;
    }
    if (b.downtimeMinutes !== null && b.downtimeMinutes !== undefined) {
      return b.downtimeMinutes > 30;
    }
    return Boolean(b.requiresRca);
  });

  const getRcaByBreakdownId = useCallback(
    (breakdownId) =>
      visibleRcaReports.find(
        (r) =>
          r.breakdownId === breakdownId ||
          String(r.breakdown_id) === String(breakdownId)
      ) || null,
    [visibleRcaReports]
  );

  const getNextBreakdownId = () =>
    `BD-2026-${String(getNextSequenceNumber(visibleBreakdowns, 'breakdownId', 0)).padStart(3, '0')}`;

  return (
    <BreakdownContext.Provider
      value={{
        breakdowns: visibleBreakdowns,
        rcaReports: visibleRcaReports,
        rcaEligibleBreakdowns,
        isBreakdownsLoading,
        breakdownsError: isAuthenticated && canViewBreakdowns ? breakdownsError : '',
        isRcaLoading,
        rcaError: isAuthenticated && canViewBreakdowns ? rcaError : '',
        nowMs,
        refreshBreakdowns,
        refreshRcaReports,
        fetchBreakdownById,
        createBreakdown,
        resolveBreakdown,
        closeBreakdown,
        updateBreakdown,
        deleteBreakdown,
        fetchRcaById,
        fetchRcaByBreakdown,
        saveRcaReport,
        uploadRcaImage,
        verifyRca,
        approveAndCloseRca,
        rejectRca,
        deleteRca,
        getRcaByBreakdownId,
        getNextBreakdownId,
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
