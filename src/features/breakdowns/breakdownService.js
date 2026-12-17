import { loadFromStorage, saveToStorage } from '../../utils/storage';

// TODO: Replace with backend API once endpoints are ready
export const TEMP_BREAKDOWNS_STORAGE_KEY = 'temp_breakdowns_v3';

export const loadTempBreakdowns = (fallback = { breakdowns: [], rcaReports: [] }) => {
  const saved = loadFromStorage(TEMP_BREAKDOWNS_STORAGE_KEY, null);
  if (!saved || typeof saved !== 'object') {
    return fallback;
  }

  const validBreakdowns = Array.isArray(saved.breakdowns)
    ? saved.breakdowns.filter(
        (b) =>
          b &&
          typeof b === 'object' &&
          (typeof b.id === 'string' && b.id.trim()
            ? true
            : typeof b.breakdownId === 'string' && b.breakdownId.trim())
      )
    : [];

  const validRcaReports = Array.isArray(saved.rcaReports)
    ? saved.rcaReports.filter(
        (r) =>
          r &&
          typeof r === 'object' &&
          typeof r.rcaId === 'string' &&
          r.rcaId.trim() &&
          typeof r.breakdownId === 'string' &&
          r.breakdownId.trim()
      )
    : [];

  return {
    breakdowns: validBreakdowns.length > 0 ? validBreakdowns : fallback.breakdowns,
    rcaReports: validRcaReports.length > 0 ? validRcaReports : fallback.rcaReports,
  };
};

export const saveTempBreakdowns = ({ breakdowns, rcaReports }) => {
  saveToStorage(TEMP_BREAKDOWNS_STORAGE_KEY, { breakdowns, rcaReports });
};
