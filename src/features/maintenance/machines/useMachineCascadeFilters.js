import { useEffect, useMemo, useState } from 'react';
import { useMachines } from '../../../context/MachineContext';

export const isMainGroupName = (name) => {
  const lower = String(name ?? '').trim().toLowerCase();
  return (
    lower.includes('injection moulding') ||
    lower.includes('utilities') ||
    lower.includes('assembly') ||
    lower.includes('aseembly')
  );
};

export const getMachineSrNo = (machine) =>
  String(machine?.machineSrNo ?? machine?.MachineSrNo ?? '').trim();

export const normalizeSrNo = (val) => {
  const trimmed = String(val ?? '').trim();
  if (!trimmed) return '';
  if (/^\d+$/.test(trimmed)) return String(Number(trimmed));
  return trimmed.toLowerCase();
};

/**
 * Shared 3-level cascading machine filter hook replicating Machine Status:
 *  1. Main Machine (Injection Moulding / Utilities / Assembly)
 *  2. Machine in selected Main Machine group (via GET /api/machines/by-main-machine)
 *  3. Auxiliary Machine matching SR No (only for Injection Moulding)
 * Strictly live API-driven via MachineContext (zero localStorage / mock JSON).
 */
export const useMachineCascadeFilters = ({
  initialMainMachine = '',
  initialMachineId = '',
  initialSubMachineKey = '',
  enabled = true,
} = {}) => {
  const {
    machines,
    machineFilterOptions,
    fetchMainMachines,
    fetchMachinesByMainMachine,
    fetchSubMachines,
  } = useMachines();

  const [filter1MainMachine, setFilter1MainMachine] =
    useState(initialMainMachine);
  const [filter2MachineId, setFilter2MachineId] = useState(
    initialMachineId ? String(initialMachineId) : ''
  );
  const [filter3SubMachineId, setFilter3SubMachineId] = useState(
    initialSubMachineKey || ''
  );

  const [mainCategoryOptions, setMainCategoryOptions] = useState([]);
  const [machinesForFilter1, setMachinesForFilter1] = useState([]);
  const [allSubMachines, setAllSubMachines] = useState([]);
  const [isFilter1Loading, setIsFilter1Loading] = useState(false);
  const [isSubLoading, setIsSubLoading] = useState(false);

  // Load distinct main machines & sub-machines in parallel on mount (non-blocking if sub-machines fails)
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;

    const init = async () => {
      setIsSubLoading(true);
      const [mainRes, subRes] = await Promise.allSettled([
        fetchMainMachines(),
        fetchSubMachines({ page_size: 500 }),
      ]);

      if (!active) return;

      if (
        mainRes.status === 'fulfilled' &&
        Array.isArray(mainRes.value?.main_machines)
      ) {
        setMainCategoryOptions(mainRes.value.main_machines);
      }

      if (subRes.status === 'fulfilled') {
        setAllSubMachines(
          Array.isArray(subRes.value?.subMachines)
            ? subRes.value.subMachines
            : []
        );
      } else {
        // Degrade non-blockingly — selectedFilter2Machine.subMachines still hydrates auxiliaries
        setAllSubMachines([]);
      }

      setIsSubLoading(false);
    };
    init();
    return () => {
      active = false;
    };
  }, [enabled, fetchMainMachines, fetchSubMachines]);

  // Fetch 2nd filter machines whenever 1st filter changes (GET /api/machines/by-main-machine)
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    const loadByMain = async () => {
      if (!filter1MainMachine) {
        setMachinesForFilter1([]);
        return;
      }
      setIsFilter1Loading(true);
      try {
        const res = await fetchMachinesByMainMachine(filter1MainMachine, {
          includeSubMachines: true,
        });
        if (active) {
          setMachinesForFilter1(
            Array.isArray(res?.machines) ? res.machines : []
          );
        }
      } catch {
        if (active) setMachinesForFilter1([]);
      } finally {
        if (active) setIsFilter1Loading(false);
      }
    };
    loadByMain();
    return () => {
      active = false;
    };
  }, [enabled, filter1MainMachine, fetchMachinesByMainMachine]);

  const mainMachineOptions = useMemo(() => {
    if (mainCategoryOptions.length > 0) return mainCategoryOptions;
    if (
      Array.isArray(machineFilterOptions?.main_machines) &&
      machineFilterOptions.main_machines.length > 0
    ) {
      return machineFilterOptions.main_machines.filter(Boolean);
    }
    const seen = new Set();
    machines.forEach((m) => {
      const val = String(m?.equipmentType ?? m?.MainMachine ?? '').trim();
      if (val) seen.add(val);
    });
    return Array.from(seen).sort((a, b) => a.localeCompare(b));
  }, [mainCategoryOptions, machineFilterOptions, machines]);

  const mainGroupFilterOptions = useMemo(() => {
    const matched = mainMachineOptions.filter(isMainGroupName);
    return matched.length > 0 ? matched : mainMachineOptions;
  }, [mainMachineOptions]);

  const isImmSelected = filter1MainMachine
    .trim()
    .toLowerCase()
    .includes('injection moulding');

  const selectedFilter2Machine = useMemo(
    () =>
      machinesForFilter1.find(
        (m) => String(m.id) === String(filter2MachineId)
      ) || null,
    [machinesForFilter1, filter2MachineId]
  );

  const selectedFilter2SrNo = selectedFilter2Machine
    ? normalizeSrNo(getMachineSrNo(selectedFilter2Machine))
    : '';

  // 3rd Filter: For Injection Moulding + selected 2nd filter machine,
  // match all auxiliary machines whose Machine SR No matches the selected IMM machine's SR No.
  const matchingAuxiliaryMachines = useMemo(() => {
    if (!isImmSelected || !selectedFilter2Machine || !selectedFilter2SrNo) {
      return [];
    }

    const byKey = new Map();
    const subCandidates = [
      ...allSubMachines,
      ...(Array.isArray(selectedFilter2Machine.subMachines)
        ? selectedFilter2Machine.subMachines
        : []),
    ];

    subCandidates.forEach((s) => {
      if (normalizeSrNo(getMachineSrNo(s)) === selectedFilter2SrNo) {
        const key = `sub-${s.id}`;
        if (!byKey.has(key)) {
          byKey.set(key, {
            ...s,
            filterKey: key,
            equipmentType: s.subCategory || 'Auxiliary Machine',
            category: '—',
            isSubMachine: true,
          });
        }
      }
    });

    machines.forEach((m) => {
      const groupName = m?.equipmentType ?? m?.MainMachine ?? '';
      if (
        !isMainGroupName(groupName) &&
        normalizeSrNo(getMachineSrNo(m)) === selectedFilter2SrNo
      ) {
        const key = `main-${m.id}`;
        if (!byKey.has(key)) {
          byKey.set(key, {
            ...m,
            filterKey: key,
            isSubMachine: false,
          });
        }
      }
    });

    return Array.from(byKey.values());
  }, [
    isImmSelected,
    selectedFilter2Machine,
    selectedFilter2SrNo,
    allSubMachines,
    machines,
  ]);

  const selectedFilter3Item = useMemo(
    () =>
      matchingAuxiliaryMachines.find(
        (s) => s.filterKey === filter3SubMachineId
      ) || null,
    [matchingAuxiliaryMachines, filter3SubMachineId]
  );

  return {
    filter1MainMachine,
    setFilter1MainMachine,
    filter2MachineId,
    setFilter2MachineId,
    filter3SubMachineId,
    setFilter3SubMachineId,
    mainGroupFilterOptions,
    machinesForFilter1,
    matchingAuxiliaryMachines,
    selectedFilter2Machine,
    selectedFilter3Item,
    isImmSelected,
    isFilter1Loading,
    isSubLoading,
  };
};
