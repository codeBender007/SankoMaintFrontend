import apiClient from '../../../services/api';

export const EQUIPMENT_TYPES = [
  'Injection Moulding Machine',
  'Twin Loader',
  'Hot Air Dryer',
  'Mold Temperature Controller',
  'Robot',
  'Grinder',
  'Utilities',
  'Assembly',
];

export const MACHINE_STATUSES = [
  'Running',
  'Under Breakdown',
  'Under Scheduled PM',
  'Idle',
];

export const REGISTER_COLUMNS = [
  { key: 'name', label: 'Machine Name' },
  { key: 'category', label: 'Category' },
  { key: 'model', label: 'Model' },
  { key: 'make', label: 'Make' },
  { key: 'type', label: 'Type' },
  { key: 'serialNo', label: 'Serial No' },
  { key: 'yearOfManufacture', label: 'Year of Manufacture' },
  { key: 'installationDate', label: 'Installation Date' },
  { key: 'maxLoad', label: 'Max Connected Load' },
];

const ALL_REGISTER_KEYS = REGISTER_COLUMNS.map((c) => c.key);
const WITHOUT_CATEGORY = ALL_REGISTER_KEYS.filter((k) => k !== 'category');

export const CATEGORY_FIELDS = {
  'Injection Moulding Machine': ALL_REGISTER_KEYS,
  'Twin Loader': WITHOUT_CATEGORY,
  'Hot Air Dryer': WITHOUT_CATEGORY,
  'Mold Temperature Controller': WITHOUT_CATEGORY,
  Robot: WITHOUT_CATEGORY,
  Grinder: WITHOUT_CATEGORY,
  Utilities: WITHOUT_CATEGORY,
  Assembly: WITHOUT_CATEGORY,
};

export const extractMachineApiError = (err, fallback = 'Request failed.') => {
  if (!err) return fallback;
  if (err?.status === 401) {
    return 'Session expired or unauthorized. Please sign in again.';
  }
  const detail = err?.data?.detail;
  if (typeof detail === 'string' && detail.trim()) {
    return detail.trim();
  }
  if (Array.isArray(detail) && detail.length > 0) {
    const first = detail[0];
    if (typeof first === 'string') return first;
    if (first?.msg) return first.msg;
  }
  if (typeof err?.message === 'string' && err.message.trim()) {
    return err.message.trim();
  }
  return fallback;
};

export const normalizeHistoryCardItem = (raw, fallbackIndex = 0) => {
  if (!raw || typeof raw !== 'object') return null;

  const sNo = raw.s_no ?? raw.sNo ?? fallbackIndex + 1;
  const historyDate = raw.history_date ?? raw.historyDate ?? '';
  const historyDateFormatted =
    raw.history_date_formatted ?? raw.historyDateFormatted ?? '';

  return {
    sNo,
    sno: String(sNo),
    breakdownId: raw.breakdown_id ?? raw.breakdownId ?? null,
    breakdownCode: raw.breakdown_code ?? raw.breakdownCode ?? '',
    machineId: raw.MachineId ?? raw.machine_id ?? raw.machineId ?? null,
    subMachineId:
      raw.SubMachineId ?? raw.sub_machine_id ?? raw.subMachineId ?? null,
    machineNameNo: raw.machine_name_no ?? raw.machineNameNo ?? '',
    historyDate,
    date: historyDateFormatted || historyDate || '',
    problem: raw.problem ?? '',
    correctiveAction: raw.corrective_action ?? raw.correctiveAction ?? '',
    rootCause: raw.root_cause ?? raw.rootCause ?? '',
    preventiveAction: raw.preventive_action ?? raw.preventiveAction ?? '',
    spareUsed: raw.spare_used ?? raw.spareUsed ?? '',
    reportedBy: raw.reported_by ?? raw.reportedBy ?? '',
    attendedBy: raw.attended_by ?? raw.attendedBy ?? '',
    downtimeMinutes: raw.downtime_minutes ?? raw.downtimeMinutes ?? null,
    breakdownCategory: raw.breakdown_category ?? raw.breakdownCategory ?? '',
    breakdownStatus: raw.breakdown_status ?? raw.breakdownStatus ?? '',
    rcaId: raw.rca_id ?? raw.rcaId ?? null,
    rcaCode: raw.rca_code ?? raw.rcaCode ?? '',
    rcaStatus: raw.rca_status ?? raw.rcaStatus ?? '',
  };
};

export const getRegisterColumns = (equipmentType = 'All') => {
  const keys = CATEGORY_FIELDS[equipmentType];
  return keys
    ? REGISTER_COLUMNS.filter((c) => keys.includes(c.key))
    : REGISTER_COLUMNS;
};

export const normalizeSubMachine = (s) => {
  if (!s || typeof s !== 'object') return null;

  const subId =
    s.SubMachineId ?? s.subMachineId ?? s.sub_machine_id ?? s.id ?? s._id ?? '';
  const machineId = s.MachineId ?? s.machineId ?? s.machine_id ?? '';

  return {
    ...s,
    id: String(subId),
    subMachineId: subId,
    machineId: String(machineId),
    subCategory:
      s.SubCategory ?? s.subCategory ?? s.sub_category ?? s.auxiliaryType ?? '',
    sno: s.Sno ?? s.sno ?? null,
    name: s.MachineName ?? s.name ?? s.machineName ?? s.machine_name ?? '',
    machineSrNo:
      s.MachineSrNo ?? s.machineSrNo ?? s.machine_sr_no ?? s.srNo ?? '',
    model: s.Model ?? s.model ?? '',
    make: s.Make ?? s.make ?? '',
    type: s.Type ?? s.type ?? '',
    serialNo: s.SerialNo ?? s.serialNo ?? s.serial_no ?? '',
    yearOfManufacture: String(
      s.YearOfManu ?? s.yearOfManufacture ?? s.year_of_manufacture ?? ''
    ),
    installationDate:
      s.InstallDate ??
      s.InstalLDate ??
      s.installationDate ??
      s.installation_date ??
      '',
    maxLoad:
      s.MaxConnect ?? s.maxLoad ?? s.max_load ?? s.maxConnectedLoad ?? '',
    approxCost: s.ApproxCostInr ?? s.approxCost ?? s.approx_cost ?? '',
    createdAt: s.CreatedAt ?? s.createdAt ?? s.created_at ?? '',
    updatedAt: s.UpdatedAt ?? s.updatedAt ?? s.updated_at ?? '',
  };
};

export const normalizeMachine = (m) => {
  if (!m || typeof m !== 'object') return null;

  const id = m.MachineId ?? m.id ?? m.machineId ?? m.machine_id ?? m._id ?? '';
  const rawSubs = Array.isArray(m.sub_machines)
    ? m.sub_machines.map(normalizeSubMachine).filter(Boolean)
    : [];

  return {
    ...m,
    id: String(id),
    sno: m.Sno ?? m.sno ?? null,
    name: m.MachineName ?? m.name ?? m.machineName ?? m.machine_name ?? '',
    equipmentType:
      m.MainMachine ??
      m.equipmentType ??
      m.equipment_type ??
      m.mainMachine ??
      m.main_machine ??
      m.mainMachineName ??
      m.main_machine_name ??
      '',
    category: m.Category ?? m.category ?? '',
    machineSrNo:
      m.MachineSrNo ??
      m.machineSrNo ??
      m.machine_sr_no ??
      m.srNo ??
      m.sr_no ??
      '',
    model: m.Model ?? m.model ?? '',
    make: m.Make ?? m.make ?? '',
    type: m.Type ?? m.type ?? '',
    serialNo: m.SerialNo ?? m.serialNo ?? m.serial_no ?? '',
    yearOfManufacture: String(
      m.YearOfManu ??
        m.yearOfManufacture ??
        m.year_of_manufacture ??
        m.year_of_manu ??
        m.yearOfManu ??
        ''
    ),
    installationDate:
      m.InstallDate ??
      m.InstalLDate ??
      m.installationDate ??
      m.installation_date ??
      '',
    maxLoad:
      m.MaxConnect ??
      m.maxLoad ??
      m.max_load ??
      m.maxConnectedLoad ??
      m.max_connected_load ??
      m.max_connect ??
      '',
    approxCost: m.ApproxCostInr ?? m.approxCost ?? m.approx_cost ?? '',
    line: m.line ?? '',
    status: m.status ?? 'Running',
    remarks: m.remarks ?? '',
    runningHours: m.runningHours ?? m.running_hours ?? '0 hrs',
    lastMaintenance: m.lastMaintenance ?? m.last_maintenance ?? '—',
    lastUpdated:
      m.UpdatedAt ?? m.lastUpdated ?? m.last_updated ?? m.updatedAt ?? '',
    subMachineCount: m.sub_machine_count ?? rawSubs.length,
    subMachines: rawSubs,
  };
};

const toNullIfBlank = (val) => {
  if (val === undefined || val === null) return null;
  const trimmed = String(val).trim();
  return trimmed === '' ? null : trimmed;
};

const toIntOrNull = (val) => {
  const cleaned = toNullIfBlank(val);
  if (cleaned === null) return null;
  const num = Number(cleaned);
  return Number.isInteger(num) ? num : null;
};

const toFloatOrNull = (val) => {
  const cleaned = toNullIfBlank(val);
  if (cleaned === null) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
};

const buildMachinePayload = (payload = {}) => ({
  MainMachine: toNullIfBlank(payload.MainMachine ?? payload.equipmentType),
  Sno: toIntOrNull(payload.Sno ?? payload.sno),
  MachineName: toNullIfBlank(payload.MachineName ?? payload.name) || '',
  Category: toNullIfBlank(payload.Category ?? payload.category),
  MachineSrNo: toNullIfBlank(payload.MachineSrNo ?? payload.machineSrNo),
  Model: toNullIfBlank(payload.Model ?? payload.model),
  Make: toNullIfBlank(payload.Make ?? payload.make),
  Type: toNullIfBlank(payload.Type ?? payload.type),
  SerialNo: toNullIfBlank(payload.SerialNo ?? payload.serialNo),
  YearOfManu: toIntOrNull(payload.YearOfManu ?? payload.yearOfManufacture),
  InstallDate: toNullIfBlank(
    payload.InstallDate ?? payload.InstalLDate ?? payload.installationDate
  ),
  MaxConnect: toNullIfBlank(payload.MaxConnect ?? payload.maxLoad),
  ApproxCostInr: toFloatOrNull(payload.ApproxCostInr ?? payload.approxCost),
});

const buildSubMachinePayload = (payload = {}, { includeMachineId = true } = {}) => {
  const base = {
    SubCategory: toNullIfBlank(payload.SubCategory ?? payload.subCategory) || '',
    Sno: toIntOrNull(payload.Sno ?? payload.sno),
    MachineName: toNullIfBlank(payload.MachineName ?? payload.name) || '',
    MachineSrNo: toNullIfBlank(payload.MachineSrNo ?? payload.machineSrNo),
    Model: toNullIfBlank(payload.Model ?? payload.model),
    Make: toNullIfBlank(payload.Make ?? payload.make),
    Type: toNullIfBlank(payload.Type ?? payload.type),
    SerialNo: toNullIfBlank(payload.SerialNo ?? payload.serialNo),
    YearOfManu: toIntOrNull(payload.YearOfManu ?? payload.yearOfManufacture),
    InstallDate: toNullIfBlank(
      payload.InstallDate ?? payload.InstalLDate ?? payload.installationDate
    ),
    MaxConnect: toNullIfBlank(payload.MaxConnect ?? payload.maxLoad),
    ApproxCostInr: toFloatOrNull(payload.ApproxCostInr ?? payload.approxCost),
  };

  if (includeMachineId) {
    const mid = toIntOrNull(payload.MachineId ?? payload.machineId);
    if (mid !== null) {
      base.MachineId = mid;
    }
  }
  return base;
};

const buildQueryString = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      query.set(key, String(val).trim());
    }
  });
  const qs = query.toString();
  return qs ? `?${qs}` : '';
};

// Backend API methods for Machine Master (/api/machines)
export const machineService = {
  async fetchMachines(params = {}) {
    const normalizedParams = { ...params };
    if (
      normalizedParams.limit !== undefined &&
      normalizedParams.page_size === undefined
    ) {
      normalizedParams.page_size = normalizedParams.limit;
      delete normalizedParams.limit;
    }

    const qs = buildQueryString(normalizedParams);
    const res = await apiClient.get(`/api/machines${qs}`);
    const rawMachines = Array.isArray(res)
      ? res
      : Array.isArray(res?.machines)
        ? res.machines
        : Array.isArray(res?.items)
          ? res.items
          : Array.isArray(res?.data)
            ? res.data
            : [];

    return {
      machines: rawMachines.map(normalizeMachine).filter(Boolean),
      pagination: res?.pagination || {
        total: res?.total ?? rawMachines.length,
        page: res?.page ?? 1,
        page_size: res?.page_size ?? rawMachines.length,
        total_pages: res?.total_pages ?? 1,
      },
      filters: {
        main_machines: Array.isArray(res?.filters?.main_machines)
          ? res.filters.main_machines
          : [],
        categories: Array.isArray(res?.filters?.categories)
          ? res.filters.categories
          : [],
        makes: Array.isArray(res?.filters?.makes) ? res.filters.makes : [],
        sub_categories: Array.isArray(res?.filters?.sub_categories)
          ? res.filters.sub_categories
          : [],
      },
    };
  },

  async fetchMainMachines() {
    try {
      const res = await apiClient.get('/api/machines/main-machines');
      const list = Array.isArray(res?.main_machines)
        ? res.main_machines.filter(Boolean)
        : Array.isArray(res)
          ? res.filter(Boolean)
          : [];
      return {
        total: res?.total ?? list.length,
        main_machines: list,
      };
    } catch (err) {
      const status = err?.statusCode ?? err?.status;
      if (status === 422 || status === 404) {
        const fallback = await this.fetchMachines({ page_size: 500 });
        const fromFilters = Array.isArray(fallback?.filters?.main_machines)
          ? fallback.filters.main_machines.filter(Boolean)
          : [];
        const list =
          fromFilters.length > 0
            ? fromFilters
            : Array.from(
                new Set(
                  fallback.machines
                    .map((m) => String(m.equipmentType ?? '').trim())
                    .filter(Boolean)
                )
              );
        return { total: list.length, main_machines: list };
      }
      throw err;
    }
  },

  async fetchMachinesByMainMachine(
    mainMachine,
    { includeSubMachines = true } = {}
  ) {
    try {
      const qs = buildQueryString({
        main_machine: mainMachine,
        include_sub_machines: includeSubMachines,
      });
      const res = await apiClient.get(`/api/machines/by-main-machine${qs}`);
      const rawMachines = Array.isArray(res?.machines) ? res.machines : [];
      return {
        main_machine: res?.main_machine ?? mainMachine ?? null,
        total: res?.total ?? rawMachines.length,
        machines: rawMachines.map(normalizeMachine).filter(Boolean),
      };
    } catch (err) {
      // If running against a backend instance where /by-main-machine hits /{machine_id} (422/404),
      // fall back to GET /api/machines?main_machine=...&include_sub_machines=...
      const status = err?.statusCode ?? err?.status;
      if (status === 422 || status === 404) {
        const fallback = await this.fetchMachines({
          main_machine: mainMachine,
          include_sub_machines: includeSubMachines,
          page_size: 500,
        });
        return {
          main_machine: mainMachine ?? null,
          total: fallback.machines.length,
          machines: fallback.machines,
        };
      }
      throw err;
    }
  },

  async fetchMachineById(id) {
    const res = await apiClient.get(`/api/machines/${encodeURIComponent(id)}`);
    const raw = res?.machine ?? res?.data ?? res;
    return normalizeMachine(raw);
  },

  async createMachine(payload) {
    const res = await apiClient.post(
      '/api/machines',
      buildMachinePayload(payload)
    );
    const raw = res?.machine ?? res?.data ?? res;
    return normalizeMachine(raw);
  },

  async updateMachine(id, payload) {
    const res = await apiClient.put(
      `/api/machines/${encodeURIComponent(id)}`,
      buildMachinePayload(payload)
    );
    const raw = res?.machine ?? res?.data ?? res;
    return normalizeMachine(raw);
  },

  async updateMachineStatus(id, status) {
    const res = await apiClient.patch(
      `/api/machines/${encodeURIComponent(id)}/status`,
      { status }
    );
    const raw = res?.machine ?? res?.data ?? res;
    return normalizeMachine(raw);
  },

  async deactivateMachine(id) {
    const res = await apiClient.delete(
      `/api/machines/${encodeURIComponent(id)}`
    );
    const raw = res?.machine ?? res?.data ?? null;
    return raw ? normalizeMachine(raw) : { id };
  },

  async bulkDeleteMachines(machineIds = []) {
    return apiClient.post('/api/machines/bulk-delete', {
      machine_ids: machineIds.map((id) => Number(id) || id),
    });
  },

  async uploadMachinesExcel(file, { sheetName, duplicateMode } = {}) {
    const qs = buildQueryString({
      sheet_name: sheetName,
      duplicate_mode: duplicateMode,
    });
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.post(`/api/machines/upload-excel${qs}`, formData);
  },

  // Sub-Machine APIs (/api/machines/sub-machines & /api/machines/{id}/sub-machines)
  async fetchSubMachines(params = {}) {
    const qs = buildQueryString(params);
    const res = await apiClient.get(`/api/machines/sub-machines${qs}`);
    const rawSubs = Array.isArray(res)
      ? res
      : Array.isArray(res?.sub_machines)
        ? res.sub_machines
        : Array.isArray(res?.items)
          ? res.items
          : Array.isArray(res?.data)
            ? res.data
            : [];
    return {
      total: res?.total ?? rawSubs.length,
      machine_id: res?.machine_id ?? null,
      sub_categories: Array.isArray(res?.sub_categories)
        ? res.sub_categories
        : [],
      sub_machines: rawSubs.map(normalizeSubMachine).filter(Boolean),
    };
  },

  async createSubMachine(payload) {
    const res = await apiClient.post(
      '/api/machines/sub-machines',
      buildSubMachinePayload(payload, { includeMachineId: true })
    );
    const raw = res?.sub_machine ?? res?.data ?? res;
    return normalizeSubMachine(raw);
  },

  async fetchSubMachineById(subMachineId) {
    const res = await apiClient.get(
      `/api/machines/sub-machines/${encodeURIComponent(subMachineId)}`
    );
    const raw = res?.sub_machine ?? res?.data ?? res;
    return normalizeSubMachine(raw);
  },

  async updateSubMachine(subMachineId, payload) {
    const res = await apiClient.put(
      `/api/machines/sub-machines/${encodeURIComponent(subMachineId)}`,
      buildSubMachinePayload(payload, { includeMachineId: true })
    );
    const raw = res?.sub_machine ?? res?.data ?? res;
    return normalizeSubMachine(raw);
  },

  async deleteSubMachine(subMachineId) {
    return apiClient.delete(
      `/api/machines/sub-machines/${encodeURIComponent(subMachineId)}`
    );
  },

  async bulkDeleteSubMachines(subMachineIds = []) {
    return apiClient.post('/api/machines/sub-machines/bulk-delete', {
      sub_machine_ids: subMachineIds.map((id) => Number(id) || id),
    });
  },

  async fetchMachineSubMachines(machineId, params = {}) {
    const qs = buildQueryString(params);
    const res = await apiClient.get(
      `/api/machines/${encodeURIComponent(machineId)}/sub-machines${qs}`
    );
    const rawSubs = Array.isArray(res?.sub_machines) ? res.sub_machines : [];
    return {
      total: res?.total ?? rawSubs.length,
      machine_id: res?.machine_id ?? machineId,
      sub_categories: Array.isArray(res?.sub_categories)
        ? res.sub_categories
        : [],
      sub_machines: rawSubs.map(normalizeSubMachine).filter(Boolean),
    };
  },

  async createMachineSubMachine(machineId, payload) {
    const res = await apiClient.post(
      `/api/machines/${encodeURIComponent(machineId)}/sub-machines`,
      buildSubMachinePayload(payload, { includeMachineId: false })
    );
    const raw = res?.sub_machine ?? res?.data ?? res;
    return normalizeSubMachine(raw);
  },

  async fetchMachineHistoryCard(machineId, params = {}) {
    const requestedPage = params?.page ?? 1;
    const requestedPageSize = params?.page_size ?? 500;
    const queryBase = {
      sort_order: 'asc',
      ...params,
      page: requestedPage,
      page_size: requestedPageSize,
    };

    const qs = buildQueryString(queryBase);
    const firstRes = await apiClient.get(
      `/api/machines/${encodeURIComponent(machineId)}/history-card${qs}`
    );

    const collected = Array.isArray(firstRes?.items) ? [...firstRes.items] : [];
    const totalPages = Math.min(Number(firstRes?.total_pages ?? 1) || 1, 20);

    if (!params?.page && totalPages > 1) {
      for (let nextPage = 2; nextPage <= totalPages; nextPage += 1) {
        const nextQs = buildQueryString({ ...queryBase, page: nextPage });
        const nextRes = await apiClient.get(
          `/api/machines/${encodeURIComponent(machineId)}/history-card${nextQs}`
        );
        if (Array.isArray(nextRes?.items) && nextRes.items.length > 0) {
          collected.push(...nextRes.items);
        }
      }
    }

    const items = collected
      .map((item, idx) => normalizeHistoryCardItem(item, idx))
      .filter(Boolean);

    return {
      formatNo: firstRes?.format_no ?? 'STD/MNT/F07',
      revisionNo: firstRes?.revision_no ?? '00',
      revisionDate: firstRes?.revision_date ?? '2018-11-18',
      machineId: firstRes?.MachineId ?? firstRes?.machine_id ?? machineId,
      mainMachine: firstRes?.MainMachine ?? firstRes?.main_machine ?? '',
      machineName: firstRes?.MachineName ?? firstRes?.machine_name ?? '',
      machineSerialNo:
        firstRes?.MachineSerialNo ?? firstRes?.machine_serial_no ?? '',
      machineNameNo: firstRes?.machine_name_no ?? firstRes?.machineNameNo ?? '',
      total: firstRes?.total ?? items.length,
      page: firstRes?.page ?? requestedPage,
      pageSize: firstRes?.page_size ?? requestedPageSize,
      totalPages,
      items,
    };
  },
};
