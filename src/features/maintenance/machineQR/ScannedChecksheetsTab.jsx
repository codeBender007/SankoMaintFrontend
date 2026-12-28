import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ClipboardCheck,
  Clock,
  Cpu,
  ExternalLink,
  Loader2,
  RefreshCw,
  ScanLine,
  Wrench,
} from 'lucide-react';
import StatusBadge from '../../../components/common/StatusBadge';
import qrCodeApiService, { extractQrApiError } from './qrCodeApiService';

const STATUS_BADGE_MAP = {
  OPEN: { label: 'Open', variant: 'blue' },
  DRAFT: { label: 'Draft', variant: 'slate' },
  IN_PROGRESS: { label: 'In Progress', variant: 'orange' },
  PENDING_ENGINEER_REVIEW: { label: 'Pending Engineer Review', variant: 'orange' },
  PENDING_ADMIN_APPROVAL: { label: 'Pending Admin Approval', variant: 'blue' },
  REJECTED: { label: 'Rejected', variant: 'red' },
  CLOSED: { label: 'Closed', variant: 'green' },
};

const FREQ_LABEL_MAP = {
  M: 'Monthly',
  Q: 'Quarterly',
  H: 'Half-Yearly',
  Y: 'Yearly',
  Daily: 'Daily',
  Weekly: 'Weekly',
  Monthly: 'Monthly',
};

const formatStatusMeta = (rawStatus) => {
  const key = String(rawStatus || 'OPEN').toUpperCase();
  return STATUS_BADGE_MAP[key] || { label: rawStatus || 'Open', variant: 'slate' };
};

const formatFrequencyLabel = (freq) =>
  FREQ_LABEL_MAP[freq] || freq || '—';

const ScannedChecksheetsTab = ({
  qrToken,
  initialScanData,
  onGoToScan,
}) => {
  const navigate = useNavigate();

  const [fetchedResult, setFetchedResult] = useState({ token: '', data: null, error: '' });
  const [isManualLoading, setIsManualLoading] = useState(false);

  const matchesPreloaded = Boolean(
    qrToken &&
      initialScanData?.qr?.qr_token &&
      String(initialScanData.qr.qr_token).toLowerCase() ===
        String(qrToken).toLowerCase()
  );

  const matchesFetched = Boolean(
    qrToken &&
      fetchedResult.token &&
      String(fetchedResult.token).toLowerCase() === String(qrToken).toLowerCase()
  );

  const fetchScanResult = useCallback(async (tokenToFetch) => {
    if (!tokenToFetch) return;
    setIsManualLoading(true);
    try {
      const res = await qrCodeApiService.scanMachineQr(tokenToFetch);
      setFetchedResult({ token: tokenToFetch, data: res, error: '' });
    } catch (err) {
      setFetchedResult({
        token: tokenToFetch,
        data: null,
        error: extractQrApiError(
          err,
          `Could not load checksheets for QR token "${tokenToFetch}".`
        ),
      });
    } finally {
      setIsManualLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!qrToken || matchesPreloaded) return undefined;
    let active = true;
    qrCodeApiService
      .scanMachineQr(qrToken)
      .then((res) => {
        if (active) {
          setFetchedResult({ token: qrToken, data: res, error: '' });
        }
      })
      .catch((err) => {
        if (active) {
          setFetchedResult({
            token: qrToken,
            data: null,
            error: extractQrApiError(
              err,
              `Could not load checksheets for QR token "${qrToken}".`
            ),
          });
        }
      });
    return () => {
      active = false;
    };
  }, [qrToken, matchesPreloaded]);

  const scanData = matchesFetched
    ? fetchedResult.data
    : matchesPreloaded
      ? initialScanData
      : null;
  const errorMessage = matchesFetched ? fetchedResult.error : '';
  const isLoading =
    isManualLoading || (Boolean(qrToken) && !matchesPreloaded && !matchesFetched);

  const handleOpenMachineChecksheet = (sheet) => {
    const machineId = scanData?.machine?.machine_id;
    if (sheet.sheet_type === 'PERIODIC_PM') {
      navigate(`/machines/pm-checksheet?pmId=${encodeURIComponent(sheet.code)}`);
      return;
    }
    const params = new URLSearchParams();
    if (machineId != null) params.set('id', String(machineId));
    params.set('recordId', sheet.code);
    params.set('scheduleId', sheet.code);
    params.set('taskId', sheet.code);
    if (sheet.frequency) params.set('frequency', sheet.frequency);
    navigate(`/machines/checksheet?${params.toString()}`);
  };

  const handleOpenAuxChecksheet = (auxSheet) => {
    const machineId = scanData?.machine?.machine_id;
    const params = new URLSearchParams();
    if (machineId != null) params.set('id', String(machineId));
    params.set('recordId', auxSheet.aux_pm_code);
    params.set('scheduleId', auxSheet.aux_pm_code);
    params.set('taskId', auxSheet.aux_pm_code);
    if (auxSheet.frequency) params.set('frequency', auxSheet.frequency);
    params.set('aux', '1');
    if (auxSheet.sub_machine_id != null) {
      params.set('subMachineId', String(auxSheet.sub_machine_id));
    }
    if (auxSheet.auxiliary_type) {
      params.set('auxType', auxSheet.auxiliary_type);
    }
    navigate(`/machines/checksheet?${params.toString()}`);
  };

  if (!qrToken) {
    return (
      <div className="bg-white rounded-2xl border border-dashed border-[#cbd5e1] p-10 text-center max-w-xl mx-auto">
        <div className="w-14 h-14 rounded-2xl bg-[#eef4ff] text-[#0c1bd6] flex items-center justify-center mx-auto mb-3">
          <ClipboardCheck className="w-7 h-7" />
        </div>
        <h3 className="text-base font-extrabold text-[#0f172a]">
          No Machine QR Scanned Yet
        </h3>
        <p className="text-xs text-[#64748b] mt-1.5 max-w-sm mx-auto leading-relaxed">
          Scan a machine QR code first to view that machine&apos;s Daily, Weekly,
          Monthly, Periodic, and linked Auxiliary checksheets.
        </p>
        <button
          type="button"
          onClick={onGoToScan}
          className="mt-5 h-10 px-5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold inline-flex items-center gap-2 shadow-[0_6px_16px_rgba(12,27,214,0.22)] transition-all cursor-pointer"
        >
          <ScanLine className="w-4 h-4" />
          <span>Go to Scan QR</span>
        </button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-[#edf1f7] p-12 text-center">
        <Loader2 className="w-7 h-7 text-[#0c1bd6] animate-spin mx-auto" />
        <p className="text-xs font-bold text-[#475569] mt-3">
          Loading checksheets for QR token <span className="font-mono">{qrToken}</span>...
        </p>
      </div>
    );
  }

  if (errorMessage || !scanData) {
    return (
      <div className="bg-white rounded-2xl border border-[#fecaca] p-8 text-center max-w-xl mx-auto space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#feeceb] text-[#b91c1c] flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <p className="text-sm font-bold text-[#b91c1c]">
          {errorMessage || 'Unable to load scanned machine details.'}
        </p>
        <button
          type="button"
          onClick={onGoToScan}
          className="h-10 px-5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <ScanLine className="w-4 h-4" />
          <span>Scan Another QR Code</span>
        </button>
      </div>
    );
  }

  const machine = scanData.machine || {};
  const auxiliaries = Array.isArray(scanData.auxiliaries)
    ? scanData.auxiliaries
    : [];
  const machineChecksheets = Array.isArray(scanData.machine_checksheets)
    ? scanData.machine_checksheets
    : [];
  const auxiliaryChecksheets = Array.isArray(scanData.auxiliary_checksheets)
    ? scanData.auxiliary_checksheets
    : [];

  const machineLabel = machine.machine_sr_no
    ? `${machine.machine_name} (SR No: ${machine.machine_sr_no})`
    : machine.machine_name || `Machine #${machine.machine_id}`;

  const auxiliariesSummary =
    auxiliaries.length > 0
      ? `All Linked Auxiliaries (${auxiliaries.length}): ${auxiliaries
          .map((a) => a.sub_category || a.machine_name)
          .join(', ')}`
      : 'No Linked Auxiliaries';

  return (
    <div className="space-y-6">
      {/* Top Bar: 3 DISABLED (Read-Only) Filters Auto-Populated From Scanned QR */}
      <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-lg bg-[#eef4ff] text-[#0c1bd6] font-mono text-xs font-extrabold">
              {scanData?.qr?.qr_token || qrToken}
            </span>
            <span className="text-xs font-bold text-[#64748b]">
              Scanned Machine Context (Read-Only)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchScanResult(qrToken)}
              className="h-9 px-3 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={onGoToScan}
              className="h-9 px-3.5 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ScanLine className="w-3.5 h-3.5" />
              <span>Scan Another</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Disabled Filter 1: Machine Category */}
          <div>
            <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
              Machine Category
            </label>
            <select
              disabled
              value={machine.category || ''}
              className="w-full h-10 px-3 bg-[#f1f5f9] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#334155] cursor-not-allowed opacity-90"
            >
              <option value={machine.category || ''}>
                {machine.category || '—'}
              </option>
            </select>
          </div>

          {/* Disabled Filter 2: Machine */}
          <div>
            <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
              Machine
            </label>
            <select
              disabled
              value={machineLabel}
              className="w-full h-10 px-3 bg-[#f1f5f9] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#334155] cursor-not-allowed opacity-90"
            >
              <option value={machineLabel}>{machineLabel}</option>
            </select>
          </div>

          {/* Disabled Filter 3: Auxiliaries */}
          <div>
            <label className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5">
              Auxiliaries
            </label>
            <select
              disabled
              value={auxiliariesSummary}
              title={auxiliariesSummary}
              className="w-full h-10 px-3 bg-[#f1f5f9] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#334155] cursor-not-allowed opacity-90"
            >
              <option value={auxiliariesSummary}>{auxiliariesSummary}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Section 1: Machine Checksheets (Daily / Weekly / Monthly + Quarterly / Half-Yearly / Yearly) */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#eef4ff] text-[#0c1bd6] flex items-center justify-center shrink-0">
              <Cpu className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#0f172a]">
                Machine Checksheets ({machineChecksheets.length})
              </h3>
              <p className="text-xs text-[#64748b]">
                Daily, Weekly, Monthly (STD/MNT/F04) &amp; Quarterly, Half-Yearly,
                Yearly (STD/MNT/F06) schedules for {machine.machine_name}.
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#edf1f7] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                <th className="px-5 py-3">Code</th>
                <th className="px-5 py-3">Sheet Type</th>
                <th className="px-5 py-3">Frequency</th>
                <th className="px-5 py-3">Date / Month</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9]">
              {machineChecksheets.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-[#94a3b8] font-medium"
                  >
                    No machine checksheets scheduled for this machine yet.
                  </td>
                </tr>
              ) : (
                machineChecksheets.map((sheet) => {
                  const statusMeta = formatStatusMeta(sheet.status);
                  return (
                    <tr
                      key={`${sheet.sheet_type}-${sheet.id}`}
                      className={`transition-colors ${
                        sheet.is_due_today
                          ? 'bg-[#fffbeb]/70 hover:bg-[#fef3c7]/60'
                          : 'hover:bg-[#f8fafc]'
                      }`}
                    >
                      <td className="px-5 py-3.5 font-mono font-extrabold text-[#0f172a]">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{sheet.code}</span>
                          {sheet.is_due_today && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fff4e5] border border-[#fed7aa] text-[#c2410c] text-[10px] font-extrabold uppercase tracking-wide">
                              <Clock className="w-3 h-3" />
                              Due Today
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[#475569]">
                        {sheet.sheet_type === 'PERIODIC_PM'
                          ? 'Periodic PM (STD/MNT/F06)'
                          : 'Daily PM (STD/MNT/F04)'}
                      </td>
                      <td className="px-5 py-3.5 font-bold text-[#334155]">
                        {formatFrequencyLabel(sheet.frequency)}
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[#475569] tabular-nums">
                        {sheet.date_or_month}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge
                          label={statusMeta.label}
                          variant={statusMeta.variant}
                          showDot
                        />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenMachineChecksheet(sheet)}
                          className="h-8 px-3.5 rounded-lg bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <span>Open / Fill</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 2: Auxiliary Checksheets (MTC, Hopper Dryer, Vacuum Loader, etc.) */}
      <section className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#e8f8ef] text-[#15803d] flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#0f172a]">
                Auxiliary Checksheets ({auxiliaryChecksheets.length})
              </h3>
              <p className="text-xs text-[#64748b]">
                MTC, Hopper Dryer, Vacuum Loader, and other auxiliaries attached
                to {machine.machine_name}.
              </p>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#edf1f7] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                <th className="px-5 py-3">Code</th>
                <th className="px-5 py-3">Auxiliary Name</th>
                <th className="px-5 py-3">Frequency</th>
                <th className="px-5 py-3">Month</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9]">
              {auxiliaryChecksheets.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-[#94a3b8] font-medium"
                  >
                    No auxiliary checksheets scheduled for this machine yet.
                  </td>
                </tr>
              ) : (
                auxiliaryChecksheets.map((aux) => {
                  const statusMeta = formatStatusMeta(aux.status);
                  return (
                    <tr
                      key={aux.aux_pm_id}
                      className={`transition-colors ${
                        aux.is_due_today
                          ? 'bg-[#fffbeb]/70 hover:bg-[#fef3c7]/60'
                          : 'hover:bg-[#f8fafc]'
                      }`}
                    >
                      <td className="px-5 py-3.5 font-mono font-extrabold text-[#0f172a]">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>{aux.aux_pm_code}</span>
                          {aux.is_due_today && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#fff4e5] border border-[#fed7aa] text-[#c2410c] text-[10px] font-extrabold uppercase tracking-wide">
                              <Clock className="w-3 h-3" />
                              Due Today
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-[#0f172a]">
                          {aux.equipment_name}
                        </p>
                        <p className="text-[11px] font-medium text-[#64748b]">
                          {aux.auxiliary_type}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 font-bold text-[#334155]">
                        {formatFrequencyLabel(aux.frequency)}
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[#475569] tabular-nums">
                        {aux.month_year}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge
                          label={statusMeta.label}
                          variant={statusMeta.variant}
                          showDot
                        />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenAuxChecksheet(aux)}
                          className="h-8 px-3.5 rounded-lg bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <span>Open / Fill</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

export default ScannedChecksheetsTab;
