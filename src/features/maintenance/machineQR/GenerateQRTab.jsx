import { useCallback, useEffect, useState } from 'react';
import {
  QrCode,
  Printer,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../../../context/AuthContext';
import {
  useMachineCascadeFilters,
  getMachineSrNo,
} from '../machines/useMachineCascadeFilters';
import qrCodeApiService, { extractQrApiError } from './qrCodeApiService';

const GenerateQRTab = ({ onOpenScannedToken }) => {
  const { activeRole, user } = useAuth();
  const normalizedRole = String(activeRole || user?.role || user?.roleName || '')
    .trim()
    .toLowerCase();
  const canGenerate =
    normalizedRole === 'admin' ||
    normalizedRole === 'engineer' ||
    normalizedRole === 'maintenance engineer';

  const {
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
  } = useMachineCascadeFilters({ enabled: true });

  const [generatedQr, setGeneratedQr] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  const [savedQrs, setSavedQrs] = useState([]);
  const [isLoadingList, setIsLoadingList] = useState(false);

  const loadSavedQrs = useCallback(async () => {
    setIsLoadingList(true);
    try {
      const res = await qrCodeApiService.listMachineQrs({ is_active: true });
      setSavedQrs(Array.isArray(res?.items) ? res.items : []);
    } catch {
      setSavedQrs([]);
    } finally {
      setIsLoadingList(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    qrCodeApiService
      .listMachineQrs({ is_active: true })
      .then((res) => {
        if (active) {
          setSavedQrs(Array.isArray(res?.items) ? res.items : []);
        }
      })
      .catch(() => {
        if (active) setSavedQrs([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleFilter1Change = (value) => {
    setFilter1MainMachine(value);
    setFilter2MachineId('');
    setFilter3SubMachineId('');
    setErrorMessage('');
    setStatusMessage('');
  };

  const handleFilter2Change = (value) => {
    setFilter2MachineId(value);
    setFilter3SubMachineId('');
    setErrorMessage('');
    setStatusMessage('');
  };

  const handleFilter3Change = (value) => {
    setFilter3SubMachineId(value);
    setErrorMessage('');
    setStatusMessage('');
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!canGenerate) {
      setErrorMessage(
        'Only Admin or Maintenance Engineer can generate Machine QR codes.'
      );
      return;
    }
    if (!filter1MainMachine || !filter2MachineId) {
      setErrorMessage(
        'Please select both Machine Category and Machine Name first.'
      );
      return;
    }

    const subMachineId =
      selectedFilter3Item && selectedFilter3Item.isSubMachine
        ? selectedFilter3Item.subMachineId ?? selectedFilter3Item.id ?? null
        : null;

    setIsGenerating(true);
    setErrorMessage('');
    setStatusMessage('');

    try {
      const res = await qrCodeApiService.generateMachineQr({
        machine_id: Number(filter2MachineId),
        sub_machine_id: subMachineId != null ? Number(subMachineId) : null,
      });
      const qrObj = res?.qr || res;
      setGeneratedQr(qrObj);
      setStatusMessage(
        res?.message ||
          (res?.created
            ? 'Machine QR code generated successfully.'
            : 'Loaded existing active QR code for this machine.')
      );
      loadSavedQrs();
    } catch (err) {
      setErrorMessage(
        extractQrApiError(err, 'Failed to generate Machine QR code.')
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Top Form + Generated QR Preview Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: 3-Level Cascading Selection Form */}
        <form
          onSubmit={handleGenerate}
          className="lg:col-span-7 bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] p-5 sm:p-6 space-y-5 qr-no-print"
        >
          <div>
            <h2 className="text-base font-extrabold text-[#0f172a]">
              Generate Machine QR Code
            </h2>
            <p className="text-xs text-[#64748b] mt-1">
              Select the machine category and machine name (auxiliary is optional)
              to generate a unique printable QR sticker.
            </p>
          </div>

          {!canGenerate && (
            <div className="p-3.5 rounded-xl bg-[#fff4e5] border border-[#fed7aa] text-[#c2410c] text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>
                Only Admin or Maintenance Engineer can generate new QR codes. You
                can switch to the <strong>Scan</strong> tab to scan a machine QR.
              </span>
            </div>
          )}

          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-[#feeceb] border border-[#fecaca] text-[#b91c1c] text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {statusMessage && (
            <div className="p-3.5 rounded-xl bg-[#e8f8ef] border border-[#bbf7d0] text-[#15803d] text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          <div className="space-y-4">
            {/* Filter 1: Machine Category */}
            <div>
              <label
                htmlFor="qr-filter-category"
                className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5"
              >
                Filter 1: Machine Category *
              </label>
              <select
                id="qr-filter-category"
                required
                value={filter1MainMachine}
                onChange={(e) => handleFilter1Change(e.target.value)}
                disabled={!canGenerate}
                className="w-full h-11 px-3.5 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <option value="">Select Machine Category</option>
                {mainGroupFilterOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            {/* Filter 2: Machine Name */}
            <div>
              <label
                htmlFor="qr-filter-machine"
                className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5"
              >
                Filter 2: Machine Name *
              </label>
              <select
                id="qr-filter-machine"
                required
                value={filter2MachineId}
                onChange={(e) => handleFilter2Change(e.target.value)}
                disabled={!canGenerate || !filter1MainMachine || isFilter1Loading}
                className="w-full h-11 px-3.5 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {!filter1MainMachine ? (
                  <option value="">Select Machine Category First</option>
                ) : isFilter1Loading ? (
                  <option value="">Loading machines...</option>
                ) : (
                  <>
                    <option value="">
                      Select Machine ({machinesForFilter1.length})
                    </option>
                    {machinesForFilter1.map((m) => {
                      const srNo = getMachineSrNo(m);
                      return (
                        <option key={m.id} value={String(m.id)}>
                          {m.name}
                          {srNo ? ` (SR No: ${srNo})` : ''}
                        </option>
                      );
                    })}
                  </>
                )}
              </select>
            </div>

            {/* Filter 3: Optional Auxiliary */}
            <div>
              <label
                htmlFor="qr-filter-auxiliary"
                className="block text-[11px] font-bold text-[#64748b] uppercase tracking-wider mb-1.5"
              >
                Filter 3: Auxiliary{' '}
                <span className="normal-case font-medium text-[#94a3b8]">
                  (Optional — leave blank for Main Machine QR)
                </span>
              </label>
              <select
                id="qr-filter-auxiliary"
                value={filter3SubMachineId}
                onChange={(e) => handleFilter3Change(e.target.value)}
                disabled={
                  !canGenerate ||
                  !isImmSelected ||
                  !selectedFilter2Machine ||
                  isSubLoading ||
                  matchingAuxiliaryMachines.length === 0
                }
                className="w-full h-11 px-3.5 bg-[#f8fafc] border border-[#d6deeb] rounded-xl text-xs font-bold text-[#0f172a] focus:outline-none focus:border-[#0c1bd6] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {filter1MainMachine && !isImmSelected ? (
                  <option value="">Not Applicable (Main Machine Only)</option>
                ) : !isImmSelected || !selectedFilter2Machine ? (
                  <option value="">Main Machine Only (No Auxiliary Selected)</option>
                ) : isSubLoading ? (
                  <option value="">Loading auxiliaries...</option>
                ) : matchingAuxiliaryMachines.length === 0 ? (
                  <option value="">No Linked Auxiliaries — Main Machine Only</option>
                ) : (
                  <>
                    <option value="">
                      Main Machine Only (All Linked Auxiliaries Included on Scan)
                    </option>
                    {matchingAuxiliaryMachines.map((item) => (
                      <option key={item.filterKey} value={item.filterKey}>
                        {item.name}
                        {item.subCategory ? ` — ${item.subCategory}` : ''}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={!canGenerate || isGenerating || !filter2MachineId}
              className="h-11 px-6 rounded-xl bg-[#0c1bd6] hover:bg-[#0915ad] text-white text-xs font-bold inline-flex items-center gap-2 shadow-[0_6px_16px_rgba(12,27,214,0.22)] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <QrCode className="w-4 h-4" />
              )}
              <span>
                {isGenerating ? 'Generating QR Code...' : 'Generate QR Code'}
              </span>
            </button>
          </div>
        </form>

        {/* Right: Generated QR Sticker Card (Print-Ready) */}
        <div className="lg:col-span-5">
          {generatedQr ? (
            <div
              id="machine-qr-printable-card"
              className="bg-white rounded-2xl border-2 border-[#0f172a]/15 shadow-[0_4px_20px_rgba(15,23,42,0.06)] p-6 flex flex-col items-center text-center"
            >
              <span className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#0c1bd6]">
                SANKO GOSEI MAINTENANCE
              </span>
              <h3 className="text-base font-extrabold text-[#0f172a] mt-1 leading-snug">
                {generatedQr.machine_name}
              </h3>
              <p className="text-xs font-semibold text-[#64748b] mt-0.5">
                {generatedQr.category}
                {generatedQr.machine_sr_no
                  ? ` • SR No: ${generatedQr.machine_sr_no}`
                  : ''}
              </p>
              {generatedQr.sub_machine_name && (
                <span className="mt-1.5 inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#eef4ff] text-[#0c1bd6] text-[11px] font-bold">
                  Auxiliary: {generatedQr.sub_machine_name}
                </span>
              )}

              <div className="my-5 p-3.5 bg-white border-2 border-[#e2e8f0] rounded-2xl">
                <QRCodeSVG
                  value={generatedQr.qr_token}
                  size={210}
                  level="H"
                  includeMargin
                />
              </div>

              <div className="w-full px-3.5 py-2 rounded-xl bg-[#f8fafc] border border-[#e2e8f0]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                  QR Token Label
                </p>
                <p className="text-sm font-extrabold font-mono text-[#0f172a] mt-0.5">
                  {generatedQr.qr_token}
                </p>
                {generatedQr.qr_label && (
                  <p className="text-[11px] font-medium text-[#475569] mt-0.5 truncate">
                    {generatedQr.qr_label}
                  </p>
                )}
              </div>

              <div className="mt-5 w-full flex flex-wrap items-center justify-center gap-2.5 qr-no-print">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="flex-1 h-10 px-4 rounded-xl bg-[#0f172a] hover:bg-[#1e293b] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print QR Code</span>
                </button>
                {onOpenScannedToken && (
                  <button
                    type="button"
                    onClick={() => onOpenScannedToken(generatedQr.qr_token)}
                    className="h-10 px-3.5 rounded-xl bg-[#eef4ff] hover:bg-[#dce8ff] text-[#0c1bd6] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>View Checksheets</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-dashed border-[#cbd5e1] p-10 text-center flex flex-col items-center justify-center min-h-[360px] qr-no-print">
              <div className="w-14 h-14 rounded-2xl bg-[#eef4ff] text-[#0c1bd6] flex items-center justify-center mb-3">
                <QrCode className="w-7 h-7" />
              </div>
              <h3 className="text-sm font-extrabold text-[#0f172a]">
                QR Code Preview
              </h3>
              <p className="text-xs text-[#64748b] mt-1 max-w-xs leading-relaxed">
                Select a Machine Category and Machine Name on the left, then click{' '}
                <strong>Generate QR Code</strong> to preview and print the sticker.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Recently Generated QR Codes Registry */}
      <div className="bg-white rounded-2xl border border-[#edf1f7] shadow-[0_2px_12px_rgba(15,23,42,0.03)] overflow-hidden qr-no-print">
        <div className="px-5 py-4 border-b border-[#f1f5f9] flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-[#0f172a]">
              Generated Machine QR Codes ({savedQrs.length})
            </h3>
            <p className="text-xs text-[#64748b]">
              Click any QR record to preview, print, or open its checksheets.
            </p>
          </div>
          <button
            type="button"
            onClick={loadSavedQrs}
            disabled={isLoadingList}
            className="h-9 px-3 rounded-xl bg-[#f3f6fb] hover:bg-[#e8effa] text-[#334155] text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoadingList ? 'animate-spin' : ''}`}
            />
            <span>Refresh</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#f8fafc] border-b border-[#edf1f7] text-[11px] font-bold text-[#64748b] uppercase tracking-wider">
                <th className="px-5 py-3">QR Token</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Machine</th>
                <th className="px-5 py-3">SR No</th>
                <th className="px-5 py-3">Auxiliary</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f5f9]">
              {savedQrs.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-8 text-center text-[#94a3b8] font-medium"
                  >
                    {isLoadingList
                      ? 'Loading generated QR codes...'
                      : 'No machine QR codes generated yet.'}
                  </td>
                </tr>
              ) : (
                savedQrs.map((item) => (
                  <tr
                    key={item.qr_id}
                    className="hover:bg-[#f8fafc] transition-colors"
                  >
                    <td className="px-5 py-3 font-mono font-bold text-[#0c1bd6]">
                      {item.qr_token}
                    </td>
                    <td className="px-5 py-3 font-semibold text-[#475569]">
                      {item.category}
                    </td>
                    <td className="px-5 py-3 font-bold text-[#0f172a]">
                      {item.machine_name}
                    </td>
                    <td className="px-5 py-3 font-semibold text-[#475569]">
                      {item.machine_sr_no || '—'}
                    </td>
                    <td className="px-5 py-3 font-medium text-[#475569]">
                      {item.sub_machine_name || 'Main Machine'}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setGeneratedQr(item);
                            setStatusMessage('');
                            setErrorMessage('');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#f3f6fb] hover:bg-[#e8effa] text-[#0f172a] font-bold transition-colors cursor-pointer"
                        >
                          Preview / Print
                        </button>
                        {onOpenScannedToken && (
                          <button
                            type="button"
                            onClick={() => onOpenScannedToken(item.qr_token)}
                            className="px-3 py-1.5 rounded-lg bg-[#eef4ff] hover:bg-[#dce8ff] text-[#0c1bd6] font-bold transition-colors cursor-pointer"
                          >
                            Checksheets
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default GenerateQRTab;
